import 'dotenv/config';
import express from 'express'
import db, { isConnectionError, pingDatabase } from './db.js';
import { DATABASE_UNAVAILABLE, ADMIN_REQUIRED } from '../shared/apiErrors.js';
import { createHash, timingSafeEqual } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import {
  fetchSpotifyTrack,
  upsertTrack,
  searchSpotifyTracks,
  searchAlbums,
  fetchAlbumTracks,
} from './services/trackService.js';

import { recomputeStatsForCycle } from './services/statsService.js';

import { computeCycleHighlights } from './services/highlightsService.js';

import {
  computeArtistProfile,
  computeArtistDirectory,
} from './services/artistService.js';

import { computeWrapped, listWrappedEditions } from './services/wrappedService.js';

import {
  computeArtistsWithMostTrackOfCycle,
  computeArtistsWithMostArtistOfCycle,
  computeArtistsWithMostNominations,
  computeArtistsWithMostSongsInCycle,
  computeLongestSongsAcrossAllCycles,
  computeAlbumsWithMostSongsNominated,
  computeArtistsWithMostCycleAppearances,
  computeArtistsWithLongestCycleStreak,
  computeAlbumsWithMostTrackOfCycle,
  computeBigThreeArtists
} from './services/leaderboardService.js';

const app = express();

// Anyone can read; only someone holding ADMIN_PASSWORD can change anything.
// The check sits in front of every /api route rather than on each write
// handler, so a write route added later is locked by default instead of
// depending on someone remembering to protect it.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
  console.warn('ADMIN_PASSWORD is not set: every write request will be rejected.');
}

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Hashing both sides first gives timingSafeEqual equal-length inputs, so the
// comparison takes the same time whatever was guessed, including its length.
function isAdminPassword(candidate) {
  const digest = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(candidate), digest(ADMIN_PASSWORD));
}

app.use('/api', (req, res, next) => {
  if (READ_METHODS.has(req.method)) return next();

  const header = req.get('authorization') ?? '';
  const supplied = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  if (ADMIN_PASSWORD && supplied && isAdminPassword(supplied)) return next();

  res.status(401).json({ error: 'Editing requires the admin password.', code: ADMIN_REQUIRED });
});

// Lets the unlock dialog check a password without having to change anything.
// It's a POST so the check above guards it: reaching this handler at all means
// the password was right.
app.post('/api/auth/check', (req, res) => {
  res.status(204).end();
});

app.use(express.json());

// 1) CYCLES
// a) Get all cycles
app.get('/api/cycles', async (req, res, next) => {
  try {
    const cycles = await db.cycle.findMany({
      orderBy: { id: 'desc' }
    });
    res.json(cycles);
  } catch (err) {
    next(err);
  }
});

// b) Create a new cycle
app.post('/api/cycles', async (req, res, next) => {
  try {
    const { name = '', isActive = false } = req.body;

    // Flip off any other active cycle
    if (isActive) {
      await db.cycle.updateMany({
        where: {},
        data: { isActive: false },
      });
    }

    const cycle = await db.cycle.create({
      data: { name, isActive }
    });

    res.status(201).json(cycle);
  } catch (err) {
    next(err);
  }
});

// c) Update a cycle
app.put('/api/cycles/:id', async (req, res, next) => {
  try {
    const cycleId = parseInt(req.params.id, 10);
    const { name, isActive } = req.body;

    // If setting this cycle to active, deactivate all others first
    if (isActive) {
      await db.cycle.updateMany({
        where: { NOT: { id: cycleId } },
        data: { isActive: false },
      });
    }

    const cycle = await db.cycle.update({
      where: { id: cycleId },
      data: { name, isActive },
    });
    
    res.json(cycle);
  } catch (err) {
    next(err);
  }
});

// d) Delete a cycle
app.delete('/api/cycles/:id', async (req, res, next) => {
  try {
    const cycleId = parseInt(req.params.id, 10);
    await db.cycle.delete({ where: { id: cycleId } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// 2) NOMINATIONS
// a) Get all nominations
app.get('/api/cycles/:id/nominations', async (req, res, next) => {
  try {
    const cycleId = parseInt(req.params.id, 10);
    const nominations = await db.nomination.findMany({
      where: { cycleId },
      orderBy: { rank: 'asc' },
      include: {
        track: {
          include: {
            artistLinks: { include: { artist: true } },
            album: true
          }
        }
      }
    });
    res.json(nominations);
  } catch (err) {
    next(err);
  }
});

// b) Create a new nomination
app.post('/api/nominations', async (req, res, next) => {
  try {
    const { cycleId, spotifyTrackId, youtubeVideoId, rank = null } = req.body;

    // Fetch metadata
    const fetched = spotifyTrackId
      ? await fetchSpotifyTrack(spotifyTrackId)
      : await fetchYouTubeVideo(youtubeVideoId);

    // Upsert into DB
    const track = await upsertTrack({
      spotifyId: spotifyTrackId,
      youtubeId: youtubeVideoId,
      fetched
    });

    // Create nomination
    const nomination = await db.nomination.create({
      data: { cycleId, trackId: track.id, rank }
    });

    res.status(201).json(nomination);
  } catch (err) {
    next(err);
  }
});

// c) Update a nomination
app.put('/api/nominations/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { rank } = req.body;
    const nomination = await db.nomination.update({
      where: { id },
      data: { rank },
    });
    res.json(nomination);
  } catch (err) {
    next(err);
  }
});

// d) Delete a nomination
app.delete('/api/nominations/:id', async (req, res, next) => {
  try {
    const nominationId = parseInt(req.params.id, 10);
    
    // Get the nomination first to find the associated track
    const nomination = await db.nomination.findUnique({
      where: { id: nominationId }
    });
    
    if (!nomination) {
      return res.status(404).json({ error: 'Nomination not found' });
    }
    
    // Delete the nomination
    await db.nomination.delete({ where: { id: nominationId } });
    
    // Check if this track has any other nominations
    const otherNominations = await db.nomination.findMany({
      where: { trackId: nomination.trackId }
    });
    
    // Only delete the track and its artist links if no other nominations reference it
    if (otherNominations.length === 0) {
      // First delete all TrackToArtist relationships for this track
      await db.trackToArtist.deleteMany({
        where: { trackId: nomination.trackId }
      });
      
      // Then delete the track itself
      await db.track.delete({ where: { id: nomination.trackId } });
    }
    
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});


// 3) SEARCH
// a) Get track search results
app.get('/api/search', async (req, res, next) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Query parameter "q" is required.' });
  try {
    const results = await searchSpotifyTracks(q);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

// b) Get album search results
app.get('/api/search/album', async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: 'Query parameter "q" is required.' });
    const results = await searchAlbums(q);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

// c) Get tracks from an album search result
app.get('/api/search/album/:spotifyAlbumId', async (req, res, next) => {
  try {
    const albumData = await fetchAlbumTracks(req.params.spotifyAlbumId);
    res.json(albumData);
  } catch (err) {
    next(err);
  }
});


// 4) STATS

// a) Recomputes all stats for this cycle and upserts them.
// Body: { bestNewArtistId: <artistId | null> }
app.post('/api/cycles/:id/stats', async (req, res, next) => {
  try {
    const cycleId = Number(req.params.id);
    const { bestNewArtistId = null } = req.body;

    // Ensure cycle exists
    const cycle = await db.cycle.findUnique({ where: { id: cycleId } });
    if (!cycle) {
      return res.status(404).json({ error: 'Cycle not found.' });
    }

    // Recompute & upsert
    const stats = await recomputeStatsForCycle(cycleId, bestNewArtistId);
    res.json({ message: 'Stats updated.', stats });
  } catch (err) {
    next(err);
  }
});

// b) Get stats for a cycle
app.get('/api/cycles/:id/stats', async (req, res, next) => {
  const cycleId = Number(req.params.id);
  try {
    const snapshot = await db.statsSnapshot.findUnique({
      where: { cycleId },
      include: {
        trackOfCycle: {
          include: {
            // include cover art and all linked artists
            album:       true,
            artistLinks:  { include: { artist: true } }
          }
        },
        artistOfCycle: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            // Which number Artist of the Cycle win this is for them. Counted as
            // of this cycle, like the home hero does it — an older cycle's card
            // shouldn't cite wins the artist only picked up later. Filtering the
            // relation count keeps it inside this query instead of costing a
            // second round trip.
            _count: {
              select: {
                artistOfCycle: { where: { cycleId: { lte: cycleId } } }
              }
            }
          }
        },
        bestNewArtist: { select: { id: true, name: true, imageUrl: true } },
      }
    });

    if (!snapshot) {
      return res.status(404).json({ error: 'Stats not found. Have you computed them yet?' });
    }

    // Shape the response:
    res.json({
      cycleId:          snapshot.cycleId,
      trackOfCycle: snapshot.trackOfCycle
        ? {
            id:         snapshot.trackOfCycle.id,
            title:      snapshot.trackOfCycle.title,
            artists:    snapshot.trackOfCycle.artistLinks.map(l => l.artist.name).join(', '),
            album: {
              title:    snapshot.trackOfCycle.album?.title ?? null,
              imageUrl: snapshot.trackOfCycle.album?.imageUrl ?? null
            }
          }
        : null,

      artistOfCycle: snapshot.artistOfCycle
        ? {
            id:         snapshot.artistOfCycle.id,
            name:       snapshot.artistOfCycle.name,
            imageUrl:   snapshot.artistOfCycle.imageUrl,
            winNumber:  snapshot.artistOfCycle._count.artistOfCycle
          }
        : null,

      bestNewArtist: snapshot.bestNewArtist
        ? { id: snapshot.bestNewArtist.id, name: snapshot.bestNewArtist.name, imageUrl: snapshot.bestNewArtist.imageUrl }
        : null,

      computedAt:    snapshot.computedAt
    });
  } catch (err) {
    next(err);
  }
});

// c) Context for the home hero — album/artist history and debuts for one cycle
app.get('/api/cycles/:id/highlights', async (req, res, next) => {
  try {
    const cycleId = Number(req.params.id);

    // The existence check rides along inside the highlights query rather than
    // costing its own round trip — null means no such cycle.
    const highlights = await computeCycleHighlights(cycleId);
    if (!highlights) {
      return res.status(404).json({ error: 'Cycle not found.' });
    }

    res.json(highlights);
  } catch (err) {
    next(err);
  }
});

// d) Get stats for all cycles
app.get('/api/stats', async (req, res, next) => {
  try {
    const snapshots = await db.statsSnapshot.findMany({
      include: {
        cycle: { select: { id: true, name: true, isActive: true } },
        trackOfCycle: {
          include: {
            album: true,
            artistLinks: { include: { artist: true } }
          }
        },
        artistOfCycle: { select: { id: true, name: true, imageUrl: true } },
        bestNewArtist: { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: { cycleId: 'desc' }
    });

    res.json(snapshots);
  } catch (err) {
    next(err);
  }
});

// 5) LEADERBOARD

app.get('/api/leaderboards/track-of-cycle', async (req, res, next) => {
  try {
    const data = await computeArtistsWithMostTrackOfCycle(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/artist-of-cycle', async (req, res, next) => {
  try {
    const data = await computeArtistsWithMostArtistOfCycle(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/most-nominations', async (req, res, next) => {
  try {
    const data = await computeArtistsWithMostNominations(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/most-songs-in-cycle', async (req, res, next) => {
  try {
    const data = await computeArtistsWithMostSongsInCycle(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/longest-songs', async (req, res, next) => {
  try {
    const data = await computeLongestSongsAcrossAllCycles(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/most-songs-nominated-album', async (req, res, next) => {
  try {
    const data = await computeAlbumsWithMostSongsNominated(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/artist-cycle-counts', async (req, res, next) => {
  try {
    const data = await computeArtistsWithMostCycleAppearances(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/artist-cycle-streaks', async (req, res, next) => {
  try {
    const data = await computeArtistsWithLongestCycleStreak(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/leaderboards/album-track-of-cycle', async (req, res, next) => {
  try {
    const data = await computeAlbumsWithMostTrackOfCycle(10);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// 6) ACHIEVEMENTS
// Not a ranking — a roll of everyone who has cleared the bar, so it gets its
// own route family rather than pretending to be a leaderboard.

app.get('/api/achievements/big-three', async (req, res, next) => {
  try {
    const data = await computeBigThreeArtists(20);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// 7) ARTISTS
// Registered before the static handler below — the catch-all it installs in
// production would answer these with index.html otherwise.

app.get('/api/artists', async (req, res, next) => {
  try {
    const data = await computeArtistDirectory();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

app.get('/api/artists/:id', async (req, res, next) => {
  try {
    const artistId = Number(req.params.id);
    if (!Number.isInteger(artistId)) {
      return res.status(400).json({ error: 'Artist id must be an integer.' });
    }

    const profile = await computeArtistProfile(artistId);
    if (!profile) {
      return res.status(404).json({ error: 'Artist not found.' });
    }

    res.json(profile);
  } catch (err) {
    next(err);
  }
});

// 8) WRAPPED
// One year-end edition per year. A year with no edition defined is a 404, not
// an empty payload — there's nothing to wrap.
app.get('/api/wrapped', async (req, res, next) => {
  try {
    res.json(await listWrappedEditions());
  } catch (err) {
    next(err);
  }
});

app.get('/api/wrapped/:year', async (req, res, next) => {
  try {
    const year = Number(req.params.year);
    if (!Number.isInteger(year)) {
      return res.status(400).json({ error: 'Year must be an integer.' });
    }

    const wrapped = await computeWrapped(year);
    if (!wrapped) {
      return res.status(404).json({ error: `No Wrapped for ${year}.` });
    }

    res.json(wrapped);
  } catch (err) {
    next(err);
  }
});

// 9) HEALTH
// The client's error screen polls this to find out when the database has woken
// back up, so it has to touch the database rather than just return 200 for a
// live process.
app.get('/api/health', async (req, res) => {
  try {
    await pingDatabase();
    res.json({ status: 'ok', database: 'up' });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      database: 'down',
      code: DATABASE_UNAVAILABLE,
      error: err.message,
    });
  }
});

// Serve static files from the React app (production)
if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, '../../dist');
  app.use(express.static(distPath));
  
  // An /api path that reached this far doesn't exist, and answering it with the
  // SPA shell makes a missing endpoint look like a success: a caller gets 200
  // and a page of HTML instead of an error it can act on. The keep-warm
  // scheduler hitting /api/health is exactly that case — it would report green
  // forever against a route that had been renamed.
  app.use('/api', (req, res) => {
    res.status(404).json({ error: `No such endpoint: ${req.method} ${req.originalUrl}` });
  });

  // Handle React routing, return all requests to React app
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Global error handler
//
// A database we can't reach isn't a 500 — nothing is wrong with the request and
// trying again later is the right move, which is what 503 says. The client keys
// its "database is asleep" screen off the code rather than the status so an
// unrelated 503 from a proxy doesn't get mistaken for one.
app.use((err, req, res, next) => {
  console.error(`${req.method} ${req.originalUrl} failed:`, err);

  if (isConnectionError(err)) {
    return res.status(503).json({
      error: 'The database is unavailable. It may be paused after a period of inactivity.',
      code: DATABASE_UNAVAILABLE,
    });
  }

  res.status(err.status || 500).json({ error: err.message });
});

// Start server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});