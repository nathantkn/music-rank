import db from '../db.js';
import { estimateCycleDates } from './cycleDates.js';
import { WRAPPED_STORIES } from './wrappedStories.js';

// Each Wrapped edition is a run of cycles rather than a calendar range — cycles
// don't carry dates, and a "year" here starts whenever the season does. Each
// closed edition ends the cycle before the next one opens: 2021 on Cycle 4,
// 2022 on 2021 Finale (14), 2023 on Amelia's Special (29), 2024 on american
// dream (46), 2025 on 2024 Finale (68), 2026 on Winter Break '25 (92). The newest edition runs open-ended, so cycles added
// before year end land in it without another deploy; set its endCycleId to
// close it off once the next one starts.
export const WRAPPED_EDITIONS = {
  2021: { startCycleId: 4, endCycleId: 13 },
  2022: { startCycleId: 14, endCycleId: 28 },
  2023: { startCycleId: 29, endCycleId: 45 },
  2024: { startCycleId: 46, endCycleId: 67 },
  2025: { startCycleId: 68, endCycleId: 91 },
  2026: { startCycleId: 92, endCycleId: null },
};

const TOP_LIMIT = 10;

// A Wrapped year opens in the December before it, so its winter is the run up
// to March; December at the far end of the year rides with fall rather than
// splitting winter across both ends of the story.
const SEASONS = [
  { key: 'winter', label: 'Winter' },
  { key: 'spring', label: 'Spring' },
  { key: 'summer', label: 'Summer' },
  { key: 'fall', label: 'Fall' },
];

function seasonOf(date, year) {
  const t = date.getTime();
  if (t < Date.UTC(year, 2, 1)) return 'winter';
  if (t < Date.UTC(year, 5, 1)) return 'spring';
  if (t < Date.UTC(year, 8, 1)) return 'summer';
  return 'fall';
}

const artistShape = { select: { id: true, name: true, imageUrl: true } };
const albumShape = { select: { id: true, title: true, imageUrl: true } };
const trackShape = {
  select: {
    id: true,
    title: true,
    durationMs: true,
    album: albumShape,
    artistLinks: { select: { artist: artistShape } },
  },
};

const trackArtists = (track) => track?.artistLinks?.map(link => link.artist) ?? [];

// Best rank wins; an unranked nomination never beats a ranked one.
const isBetterRank = (rank, best) => rank != null && (best == null || rank < best);
const byRank = (a, b) => (a ?? Infinity) - (b ?? Infinity);

/**
 * Ranks the artists and albums across a set of nominations. Used for the
 * whole year and again for each season, so both apply the same rules.
 */
function tally(nominations, nameOf) {
  const artists = new Map();
  const albums = new Map();
  const songIds = new Set();
  let totalMs = 0;

  for (const nom of nominations) {
    const { track } = nom;
    songIds.add(track.id);
    totalMs += track.durationMs ?? 0;
    const credited = trackArtists(track);

    // Every credited artist gets the nomination, features included — the same
    // rule the Records boards use, so the two pages agree.
    for (const artist of credited) {
      let entry = artists.get(artist.id);
      if (!entry) {
        entry = { ...artist, nominations: 0, cycles: new Set(), songs: new Set(), best: null };
        artists.set(artist.id, entry);
      }
      entry.nominations += 1;
      entry.cycles.add(nom.cycleId);
      entry.songs.add(track.id);
      if (!entry.best || isBetterRank(nom.rank, entry.best.rank)) {
        entry.best = { title: track.title, rank: nom.rank, cycleName: nameOf(nom.cycleId) };
      }
    }

    // Tracks that came in from YouTube have no album to credit.
    if (track.album) {
      let entry = albums.get(track.album.id);
      if (!entry) {
        entry = { ...track.album, nominations: 0, songs: new Set(), artistCounts: new Map(), bestRank: null };
        albums.set(track.album.id, entry);
      }
      entry.nominations += 1;
      entry.songs.add(track.id);
      if (isBetterRank(nom.rank, entry.bestRank)) entry.bestRank = nom.rank;
      for (const artist of credited) {
        entry.artistCounts.set(artist.name, (entry.artistCounts.get(artist.name) ?? 0) + 1);
      }
    }
  }

  const rankedArtists = [...artists.values()]
    .sort((a, b) =>
      b.nominations - a.nominations ||
      b.cycles.size - a.cycles.size ||
      byRank(a.best?.rank, b.best?.rank) ||
      a.name.localeCompare(b.name)
    )
    .map(a => ({
      id: a.id,
      name: a.name,
      imageUrl: a.imageUrl,
      nominations: a.nominations,
      cycles: a.cycles.size,
      songs: a.songs.size,
      bestTrack: a.best,
    }));

  const rankedAlbums = [...albums.values()]
    .sort((a, b) =>
      b.nominations - a.nominations ||
      b.songs.size - a.songs.size ||
      byRank(a.bestRank, b.bestRank) ||
      a.title.localeCompare(b.title)
    )
    .map(a => ({
      id: a.id,
      title: a.title,
      imageUrl: a.imageUrl,
      nominations: a.nominations,
      songs: a.songs.size,
      bestRank: a.bestRank,
      // The album's artist is whoever is credited on the most of its
      // nominations — a feature on one track shouldn't take the byline.
      artist: [...a.artistCounts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null,
    }));

  return {
    artists: rankedArtists,
    albums: rankedAlbums,
    songs: songIds.size,
    artistCount: artists.size,
    albumCount: albums.size,
    minutes: Math.round(totalMs / 60000),
  };
}

/**
 * Everything the Wrapped page shows for one edition, or null for a year that
 * has no edition. The whole range is a couple of hundred nominations, so it's
 * pulled in a few queries and tallied here rather than in a pile of raw SQL.
 *
 * @param {number} year
 */
export async function computeWrapped(year) {
  const edition = WRAPPED_EDITIONS[year];
  if (!edition) return null;

  const cycleRange = {
    gte: edition.startCycleId,
    ...(edition.endCycleId != null && { lte: edition.endCycleId }),
  };

  const [cycles, nominations, dates] = await Promise.all([
    db.cycle.findMany({
      where: { id: cycleRange },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        isActive: true,
        statsSnapshot: {
          select: {
            trackOfCycle: trackShape,
            artistOfCycle: artistShape,
            bestNewArtist: artistShape,
          },
        },
      },
    }),
    db.nomination.findMany({
      where: { cycleId: cycleRange },
      select: { cycleId: true, rank: true, track: trackShape },
    }),
    // Every cycle, not just this edition's — the cycles either side of the
    // range are what pin its first and last dates.
    estimateCycleDates(),
  ]);

  const cycleName = new Map(cycles.map(c => [c.id, c.name || `Cycle ${c.id}`]));
  const nameOf = (cycleId) => cycleName.get(cycleId) ?? `Cycle ${cycleId}`;

  const whole = tally(nominations, nameOf);

  // --- The per-cycle awards -----------------------------------------------
  const tracksOfCycle = [];
  const artistsOfCycle = [];
  const bestNewArtists = [];

  for (const cycle of cycles) {
    const snap = cycle.statsSnapshot;
    if (!snap) continue;
    const cycleInfo = { cycleId: cycle.id, cycleName: nameOf(cycle.id) };

    if (snap.trackOfCycle) {
      tracksOfCycle.push({
        ...cycleInfo,
        id: snap.trackOfCycle.id,
        title: snap.trackOfCycle.title,
        artists: trackArtists(snap.trackOfCycle).map(a => a.name),
        album: snap.trackOfCycle.album?.title ?? null,
        imageUrl: snap.trackOfCycle.album?.imageUrl ?? null,
      });
    }
    if (snap.artistOfCycle) artistsOfCycle.push({ ...cycleInfo, ...snap.artistOfCycle });
    if (snap.bestNewArtist) bestNewArtists.push({ ...cycleInfo, ...snap.bestNewArtist });
  }

  // Which number win this was for the artist within the year, for the
  // "×2" style badges on the Artist of the Cycle slide.
  const winsSoFar = new Map();
  for (const entry of artistsOfCycle) {
    const n = (winsSoFar.get(entry.id) ?? 0) + 1;
    winsSoFar.set(entry.id, n);
    entry.winNumber = n;
  }
  for (const entry of artistsOfCycle) entry.totalWins = winsSoFar.get(entry.id);

  // --- Seasons --------------------------------------------------------------
  // Every cycle placed on the calendar. `approx` marks the ones whose date was
  // interpolated rather than read off a hint or a live award date, so the
  // page can say so.
  const tocByCycle = new Map(tracksOfCycle.map(t => [t.cycleId, t]));
  const timeline = cycles.map(c => {
    const { date, source } = dates.get(c.id) ?? { date: new Date(), source: 'estimated' };
    const toc = tocByCycle.get(c.id);
    return {
      cycleId: c.id,
      cycleName: nameOf(c.id),
      date: date.toISOString(),
      approx: source === 'estimated',
      dateSource: source,
      season: seasonOf(date, year),
      imageUrl: toc?.imageUrl ?? null,
      trackTitle: toc?.title ?? null,
    };
  });

  const seasonByCycle = new Map(timeline.map(t => [t.cycleId, t.season]));
  const inSeason = (key) => (entry) => seasonByCycle.get(entry.cycleId) === key;

  const seasons = SEASONS.map(({ key, label }) => {
    const span = timeline.filter(t => t.season === key);
    if (!span.length) return null;
    const stats = tally(nominations.filter(inSeason(key)), nameOf);
    const aotc = artistsOfCycle.filter(inSeason(key));

    return {
      key,
      label,
      from: span[0].date,
      to: span.at(-1).date,
      cycles: span.length,
      firstCycleName: span[0].cycleName,
      lastCycleName: span.at(-1).cycleName,
      nominations: nominations.filter(inSeason(key)).length,
      minutes: stats.minutes,
      topArtist: stats.artists[0] ?? null,
      runnersUp: stats.artists.slice(1, 4).map(a => ({ id: a.id, name: a.name, imageUrl: a.imageUrl, nominations: a.nominations })),
      topAlbum: stats.albums[0] ?? null,
      tracksOfCycle: tracksOfCycle.filter(inSeason(key)),
      // Most crowns this season, when anyone took more than one.
      crowned: (() => {
        const counts = new Map();
        for (const w of aotc) counts.set(w.id, { ...w, wins: (counts.get(w.id)?.wins ?? 0) + 1 });
        const top = [...counts.values()].sort((a, b) => b.wins - a.wins)[0];
        return top && top.wins > 1 ? { id: top.id, name: top.name, imageUrl: top.imageUrl, wins: top.wins } : null;
      })(),
      bestNewArtists: bestNewArtists.filter(inSeason(key)),
    };
  }).filter(Boolean);


  // --- Story chapters ---------------------------------------------------------
  // The named cycles that meant something (wrappedStories.js), each with the
  // data its slide needs. A chapter's layout follows from what it is: a new
  // album, a head-to-head, a run of cycles, or a single moment.
  const timelineByCycle = new Map(timeline.map(t => [t.cycleId, t]));
  const aotcByCycle = new Map(artistsOfCycle.map(a => [a.cycleId, a]));
  const nomsByCycle = new Map();
  for (const nom of nominations) {
    if (!nomsByCycle.has(nom.cycleId)) nomsByCycle.set(nom.cycleId, []);
    nomsByCycle.get(nom.cycleId).push(nom);
  }
  const byNomRank = (a, b) => byRank(a.rank, b.rank);
  const songOf = (nom) => ({
    cycleId: nom.cycleId,
    rank: nom.rank,
    title: nom.track.title,
    artists: trackArtists(nom.track).map(a => a.name),
    imageUrl: nom.track.album?.imageUrl ?? null,
  });

  const chapters = (WRAPPED_STORIES[year] ?? [])
    .map(story => {
      // A chapter can only tell the cycles this edition actually has.
      const ids = story.cycles.filter(id => timelineByCycle.has(id));
      if (!ids.length) return null;

      const chapterNoms = ids.flatMap(id => nomsByCycle.get(id) ?? []);
      const cycleCards = ids.map(id => {
        const t = timelineByCycle.get(id);
        const noms = [...(nomsByCycle.get(id) ?? [])].sort(byNomRank);
        const aotc = aotcByCycle.get(id);
        return {
          cycleId: id,
          cycleName: t.cycleName,
          date: t.date,
          approx: t.approx,
          nominations: noms.length,
          trackOfCycle: tocByCycle.get(id) ?? null,
          artistOfCycle: aotc ? { id: aotc.id, name: aotc.name, imageUrl: aotc.imageUrl } : null,
          top: noms.slice(0, 3).map(songOf),
        };
      });

      // The artists the chapter is about, and what they took of it.
      const featured = (story.artists ?? []).map(name => {
        const songs = chapterNoms
          .filter(n => trackArtists(n.track).some(a => a.name === name))
          .sort(byNomRank);
        const artist = songs.length
          ? trackArtists(songs[0].track).find(a => a.name === name)
          : null;
        const albumCounts = new Map();
        for (const n of songs) {
          if (!n.track.album) continue;
          const entry = albumCounts.get(n.track.album.id) ?? { ...n.track.album, count: 0 };
          entry.count += 1;
          albumCounts.set(n.track.album.id, entry);
        }
        const album = [...albumCounts.values()].sort((a, b) => b.count - a.count)[0] ?? null;
        return {
          name,
          id: artist?.id ?? null,
          imageUrl: artist?.imageUrl ?? null,
          count: songs.length,
          album: album ? { title: album.title, imageUrl: album.imageUrl, count: album.count } : null,
          songs: songs.map(songOf),
        };
      });

      const present = featured.filter(f => f.count > 0);
      const layout =
        featured.length >= 2 ? 'versus'
        : present.length === 1 ? 'release'
        : ids.length > 1 ? 'era'
        : 'moment';

      return {
        key: `chapter-${ids[0]}`,
        layout,
        kicker: story.kicker ?? null,
        title: story.title ?? nameOf(ids[0]),
        body: story.body ?? null,
        season: timelineByCycle.get(ids[0]).season,
        nominations: chapterNoms.length,
        cycles: cycleCards,
        featured: layout === 'release' ? present : featured,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.cycles[0].cycleId - b.cycles[0].cycleId)
    .map((chapter, i) => ({ ...chapter, number: i + 1 }));

  return {
    year,
    range: {
      startCycleId: cycles[0]?.id ?? edition.startCycleId,
      startCycleName: cycles[0] ? nameOf(cycles[0].id) : null,
      endCycleId: cycles.at(-1)?.id ?? null,
      endCycleName: cycles.length ? nameOf(cycles.at(-1).id) : null,
    },
    totals: {
      cycles: cycles.length,
      nominations: nominations.length,
      songs: whole.songs,
      artists: whole.artistCount,
      albums: whole.albumCount,
      minutes: whole.minutes,
    },
    topArtists: whole.artists.slice(0, TOP_LIMIT),
    topAlbums: whole.albums.slice(0, TOP_LIMIT),
    tracksOfCycle,
    artistsOfCycle,
    bestNewArtists,
    timeline,
    seasons,
    chapters,
  };
}

/**
 * One card's worth of every edition for the gallery, newest first. Built from
 * the full computation rather than a cheaper query of its own so a card can
 * never disagree with the story it opens — and with one edition a year, that's
 * a handful of small computations at most.
 */
export async function listWrappedEditions() {
  const years = Object.keys(WRAPPED_EDITIONS).map(Number).sort((a, b) => b - a);
  const latest = years[0];

  const editions = await Promise.all(years.map(computeWrapped));
  return editions.map(w => ({
    year: w.year,
    // The newest edition is the one still collecting cycles until it's
    // closed off with an endCycleId.
    isCurrent: w.year === latest && WRAPPED_EDITIONS[w.year].endCycleId == null,
    range: w.range,
    totals: w.totals,
    topArtist: w.topArtists[0]
      ? { name: w.topArtists[0].name, imageUrl: w.topArtists[0].imageUrl }
      : null,
    topAlbum: w.topAlbums[0]
      ? { title: w.topAlbums[0].title, artist: w.topAlbums[0].artist, imageUrl: w.topAlbums[0].imageUrl }
      : null,
    // A strip of #1 covers for the card's art, one per distinct album.
    covers: [...new Set(w.tracksOfCycle.map(t => t.imageUrl).filter(Boolean))].slice(0, 8),
  }));
}
