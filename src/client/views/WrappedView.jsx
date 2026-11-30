import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { wrappedQuery, wrappedEditionsQuery } from '../lib/api'
import { initial } from '../lib/artists'
import { wrappedTransitionName, editionTheme, editionStyle } from '../lib/wrapped'
import '../styles/Wrapped.css'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Counts a number up from zero when its slide opens — the Wrapped "reveal".
function CountUp({ value, duration = 1400, delay = 0 }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0))

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value)
      return
    }
    let frame
    let start
    const tick = (now) => {
      start ??= now
      const t = Math.min(1, Math.max(0, (now - start - delay) / duration))
      // easeOutExpo — fast climb, slow settle onto the real number
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
      setShown(Math.round(value * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration, delay])

  return <>{shown.toLocaleString()}</>
}

// Cover or portrait, with a lettered tile when Spotify gave us nothing.
function Art({ src, name, round = false, className = '' }) {
  const [failed, setFailed] = useState(false)
  const shape = round ? 'wr-art--round' : ''
  if (!src || failed) {
    return (
      <div className={`wr-art wr-art--empty ${shape} ${className}`} aria-hidden="true">
        <span>{initial(name)}</span>
      </div>
    )
  }
  return (
    <div className={`wr-art ${shape} ${className}`}>
      <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
    </div>
  )
}

// Stagger helper: each child animates in a beat after the last.
const stagger = (i, base = 0) => ({ '--i': i + base })

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// ---------------------------------------------------------------------------
// Slides
// ---------------------------------------------------------------------------

function IntroSlide({ data }) {
  const digits = String(data.year).split('')
  return (
    <div className="wr-center">
      <p className="wr-kicker wr-in" style={stagger(0)}>CycleBoard presents</p>
      <h1 className="wr-year" aria-label={String(data.year)}>
        {digits.map((d, i) => (
          <span key={i} className="wr-year-digit" style={stagger(i, 1)}>{d}</span>
        ))}
      </h1>
      <p className="wr-wordmark wr-in" style={stagger(6)}>Wrapped</p>
      <p className="wr-lede wr-in" style={stagger(8)}>
        {plural(data.totals.cycles, 'cycle')}. {plural(data.totals.nominations, 'nomination')}.
        One year of your charts.
      </p>
      <p className="wr-hint wr-in" style={stagger(11)}>Tap or press → to begin</p>
    </div>
  )
}

function NumbersSlide({ data }) {
  const { totals } = data
  const hours = (totals.minutes / 60).toFixed(1)
  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>By the numbers</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>You kept the charts busy.</h2>

      <div className="wr-hero-stat wr-in" style={stagger(3)}>
        <span className="wr-hero-stat-num"><CountUp value={totals.minutes} delay={300} /></span>
        <span className="wr-hero-stat-label">minutes of music nominated</span>
        <span className="wr-hero-stat-note">That’s {hours} hours of songs that made the cut.</span>
      </div>

      <div className="wr-stat-grid">
        {[
          [totals.songs, 'songs'],
          [totals.artists, 'artists'],
          [totals.albums, 'albums'],
          [totals.cycles, 'cycles'],
        ].map(([value, label], i) => (
          <div key={label} className="wr-stat wr-in" style={stagger(i, 5)}>
            <span className="wr-stat-num"><CountUp value={value} delay={500 + i * 120} /></span>
            <span className="wr-stat-label">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TopArtistRevealSlide({ data }) {
  const top = data.topArtists[0]
  const best = top.bestTrack
  return (
    <div className="wr-reveal">
      <div className="wr-reveal-art wr-pop" style={stagger(2)}>
        <Art src={top.imageUrl} name={top.name} round />
        <span className="wr-badge-num">#1</span>
      </div>
      <div className="wr-reveal-copy">
        <p className="wr-kicker wr-in" style={stagger(0)}>Your top artist of {data.year}</p>
        <h2 className="wr-giant wr-in" style={stagger(3)}>{top.name}</h2>
        <p className="wr-lede wr-in" style={stagger(5)}>
          <strong>{plural(top.nominations, 'nomination')}</strong> across{' '}
          <strong>{top.cycles} of {data.totals.cycles}</strong> cycles, with{' '}
          {plural(top.songs, 'different song')}.
        </p>
        {best && (
          <p className="wr-callout wr-in" style={stagger(7)}>
            Peak moment: <strong>“{best.title}”</strong>
            {best.rank != null ? <> hit <strong>#{best.rank}</strong></> : ' charted'} on {best.cycleName}.
          </p>
        )}
      </div>
    </div>
  )
}

function TopArtistsSlide({ data }) {
  const [first, ...rest] = data.topArtists
  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>Most nominated</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>Your top artists</h2>

      <div className="wr-rank-feature wr-in" style={stagger(2)}>
        <span className="wr-rank-num">1</span>
        <Art src={first.imageUrl} name={first.name} round className="wr-rank-feature-art" />
        <div className="wr-rank-text">
          <span className="wr-rank-title">{first.name}</span>
          <span className="wr-rank-sub">{plural(first.nominations, 'nomination')} · {plural(first.cycles, 'cycle')}</span>
        </div>
      </div>

      <ol className="wr-rank-list">
        {rest.map((artist, i) => (
          <li key={artist.id} className="wr-rank-row wr-in" style={stagger(i, 3)}>
            <span className="wr-rank-num">{i + 2}</span>
            <Art src={artist.imageUrl} name={artist.name} round />
            <div className="wr-rank-text">
              <span className="wr-rank-title">{artist.name}</span>
              <span className="wr-rank-sub">{plural(artist.cycles, 'cycle')}</span>
            </div>
            <span className="wr-rank-value">{artist.nominations}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function TopAlbumRevealSlide({ data }) {
  const top = data.topAlbums[0]
  return (
    <div className="wr-reveal wr-reveal--flip">
      <div className="wr-reveal-art wr-reveal-art--square wr-pop" style={stagger(2)}>
        <Art src={top.imageUrl} name={top.title} />
        <span className="wr-badge-num">#1</span>
      </div>
      <div className="wr-reveal-copy">
        <p className="wr-kicker wr-in" style={stagger(0)}>Album of the year</p>
        <h2 className="wr-giant wr-giant--album wr-in" style={stagger(3)}>{top.title}</h2>
        {top.artist && <p className="wr-byline wr-in" style={stagger(4)}>{top.artist}</p>}
        <p className="wr-lede wr-in" style={stagger(6)}>
          <strong>{plural(top.songs, 'song')}</strong> off one record made your charts this year
          {top.bestRank != null && <>, peaking at <strong>#{top.bestRank}</strong></>}.
        </p>
      </div>
    </div>
  )
}

function TopAlbumsSlide({ data }) {
  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>Most nominated</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>Your top albums</h2>

      <ol className="wr-album-grid">
        {data.topAlbums.map((album, i) => (
          <li key={album.id} className={`wr-album wr-in ${i === 0 ? 'wr-album--first' : ''}`} style={stagger(i, 2)}>
            <div className="wr-album-art">
              <Art src={album.imageUrl} name={album.title} />
              <span className="wr-album-rank">{i + 1}</span>
            </div>
            <span className="wr-album-title">{album.title}</span>
            <span className="wr-album-sub">
              {album.artist ? `${album.artist} · ` : ''}{plural(album.nominations, 'nom')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function TracksOfCycleSlide({ data }) {
  const tracks = data.tracksOfCycle
  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>The #1s</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>Every Track of the Cycle</h2>
      <p className="wr-sub wr-in" style={stagger(2)}>
        {plural(tracks.length, 'song')} took the top spot this year.
      </p>

      <ol className="wr-toc-grid">
        {tracks.map((track, i) => (
          <li key={track.cycleId} className="wr-toc wr-in" style={stagger(i, 3)}>
            <Art src={track.imageUrl} name={track.title} />
            <div className="wr-toc-text">
              <span className="wr-toc-cycle">{track.cycleName}</span>
              <span className="wr-toc-title">{track.title}</span>
              <span className="wr-toc-artist">{track.artists.join(', ')}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

function ArtistsOfCycleSlide({ data }) {
  const winners = data.artistsOfCycle
  // The most-crowned artist gets the headline; a tie for the most just reads
  // as a shared crown.
  const most = Math.max(...winners.map(w => w.totalWins))
  const crowned = [...new Map(winners.filter(w => w.totalWins === most).map(w => [w.id, w.name])).values()]

  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>The crowns</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>Every Artist of the Cycle</h2>
      <p className="wr-sub wr-in" style={stagger(2)}>
        {most > 1
          ? crowned.length > 1
            ? <><strong>{crowned.join(' & ')}</strong> each wore the crown {most} times, more than anyone else.</>
            : <><strong>{crowned[0]}</strong> wore the crown {most} times, more than anyone else.</>
          : <>{plural(winners.length, 'cycle')}, {plural(winners.length, 'different winner')}.</>}
      </p>

      <ol className="wr-portrait-grid">
        {winners.map((w, i) => (
          <li key={w.cycleId} className={`wr-portrait wr-in ${w.totalWins === most && most > 1 ? 'wr-portrait--crowned' : ''}`} style={stagger(i, 3)}>
            <div className="wr-portrait-art">
              <Art src={w.imageUrl} name={w.name} round />
              {w.totalWins > 1 && <span className="wr-portrait-badge">×{w.winNumber}</span>}
            </div>
            <span className="wr-portrait-name">{w.name}</span>
            <span className="wr-portrait-cycle">{w.cycleName}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Seasons
// ---------------------------------------------------------------------------

const SEASON_ORDER = [
  { key: 'winter', label: 'Winter' },
  { key: 'spring', label: 'Spring' },
  { key: 'summer', label: 'Summer' },
  { key: 'fall', label: 'Fall' },
]

// Where a slide sits in the year: all four seasons as one clean bar, with
// the ones already told filled in, this one lit, and the rest still to come.
// Always four segments, even when a season had no cycles. The chapter variant
// is the same bar with the chapter's season picked out in its own colour.
function SeasonTimeline({ current, variant = 'season' }) {
  const currentIndex = SEASON_ORDER.findIndex(s => s.key === current)
  return (
    <ol
      className={`wr-timeline wr-timeline--${variant}`}
      aria-label={`${SEASON_ORDER[currentIndex].label}, season ${currentIndex + 1} of 4`}
    >
      {SEASON_ORDER.map((season, i) => {
        const state = i < currentIndex ? 'is-past' : i === currentIndex ? 'is-current' : 'is-future'
        return (
          <li key={season.key} className={`wr-timeline-seg wr-timeline-seg--${season.key} ${state}`}>
            <span className="wr-timeline-label">
              <SeasonGlyph season={season.key} />
              {season.label}
            </span>
            <span className="wr-timeline-track">
              <span className="wr-timeline-fill" />
            </span>
          </li>
        )
      })}
    </ol>
  )
}

// Line-drawn season marks — drawn rather than emoji so they take the slide's
// colour and render the same everywhere.
function SeasonGlyph({ season, className = '' }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg viewBox="0 0 100 100" className={`wr-glyph wr-glyph--${season} ${className}`} aria-hidden="true">
      {season === 'winter' && (
        <g {...common}>
          {[0, 60, 120].map(a => (
            <g key={a} transform={`rotate(${a} 50 50)`}>
              <line x1="50" y1="8" x2="50" y2="92" />
              <polyline points="40,18 50,28 60,18" />
              <polyline points="40,82 50,72 60,82" />
            </g>
          ))}
        </g>
      )}
      {season === 'spring' && (
        <g {...common}>
          {[0, 72, 144, 216, 288].map(a => (
            <ellipse key={a} cx="50" cy="28" rx="13" ry="20" transform={`rotate(${a} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="8" />
        </g>
      )}
      {season === 'summer' && (
        <g {...common}>
          <circle cx="50" cy="50" r="18" />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1="50" y1="6" x2="50" y2="20" transform={`rotate(${i * 30} 50 50)`} />
          ))}
        </g>
      )}
      {season === 'fall' && (
        <g {...common}>
          <path d="M50 92 C 20 70, 14 40, 50 8 C 86 40, 80 70, 50 92 Z" />
          <line x1="50" y1="96" x2="50" y2="22" />
          <polyline points="50,70 34,56" />
          <polyline points="50,70 66,56" />
          <polyline points="50,48 38,38" />
          <polyline points="50,48 62,38" />
        </g>
      )}
    </svg>
  )
}

const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const dayFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const shortYear = (d) => `'${String(d.getUTCFullYear()).slice(2)}`

// "Dec '25 – Feb '26", or "Mar – May '26" inside one year. Month-level on
// purpose: most dates are estimates and a day would claim more than we know.
function seasonRange(from, to) {
  const a = new Date(from)
  const b = new Date(to)
  const sameMonth = a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth()
  if (sameMonth) return `${monthFmt.format(a)} ${shortYear(a)}`
  if (a.getUTCFullYear() === b.getUTCFullYear()) return `${monthFmt.format(a)} – ${monthFmt.format(b)} ${shortYear(b)}`
  return `${monthFmt.format(a)} ${shortYear(a)} – ${monthFmt.format(b)} ${shortYear(b)}`
}

const cycleWhen = (entry) => `${entry.approx ? '≈ ' : ''}${dayFmt.format(new Date(entry.date))}`

function SeasonSlide({ data, seasonKey }) {
  const season = data.seasons.find(s => s.key === seasonKey)
  const cycles = data.timeline.filter(t => t.season === seasonKey)
  const approx = cycles.some(c => c.approx)
  const { topArtist, topAlbum, crowned } = season

  return (
    <div className="wr-season">
      <SeasonGlyph season={seasonKey} className="wr-season-glyph" />

      <header className="wr-season-head">
        <div className="wr-in" style={stagger(0)}>
          <SeasonTimeline current={seasonKey} />
        </div>
        <h2 className="wr-season-name wr-in" style={stagger(1)}>{season.label}</h2>
        <p className="wr-season-meta wr-in" style={stagger(2)}>
          <span className="wr-season-range">{approx ? '≈ ' : ''}{seasonRange(season.from, season.to)}</span>
          {plural(season.cycles, 'cycle')}, {season.firstCycleName}
          {season.cycles > 1 && <> → {season.lastCycleName}</>} · {plural(season.nominations, 'nomination')}
        </p>
      </header>

      <div className="wr-season-grid">
        {topArtist && (
          <section className="wr-season-card wr-season-card--artist wr-in" style={stagger(3)}>
            <h3 className="wr-season-label">Artist of the season</h3>
            <div className="wr-season-artist">
              <Art src={topArtist.imageUrl} name={topArtist.name} round className="wr-season-portrait" />
              <div>
                <span className="wr-season-artist-name">{topArtist.name}</span>
                <span className="wr-season-artist-sub">
                  {plural(topArtist.nominations, 'nomination')}
                  {topArtist.bestTrack?.rank != null && <> · peaked at #{topArtist.bestTrack.rank}</>}
                </span>
              </div>
            </div>
            {season.runnersUp.length > 0 && (
              <div className="wr-season-runners">
                <span className="wr-season-label">Close behind</span>
                <ul>
                  {season.runnersUp.map(r => (
                    <li key={r.id}>
                      <Art src={r.imageUrl} name={r.name} round />
                      <span>{r.name}</span>
                      <em>{r.nominations}</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <div className="wr-season-side">
          {topAlbum && (
            <section className="wr-season-card wr-season-album wr-in" style={stagger(4)}>
              <Art src={topAlbum.imageUrl} name={topAlbum.title} />
              <div>
                <h3 className="wr-season-label">On repeat</h3>
                <span className="wr-season-album-title" title={topAlbum.title}>{topAlbum.title}</span>
                <span className="wr-season-album-sub">
                  {topAlbum.artist ? `${topAlbum.artist} · ` : ''}{plural(topAlbum.nominations, 'nom')}
                </span>
              </div>
            </section>
          )}

          {season.tracksOfCycle.length > 0 && (
            <section className="wr-season-card wr-in" style={stagger(5)}>
              <h3 className="wr-season-label">The #1s</h3>
              <ol className="wr-season-ones">
                {season.tracksOfCycle.map(t => {
                  const when = cycles.find(c => c.cycleId === t.cycleId)
                  return (
                    <li key={t.cycleId}>
                      <Art src={t.imageUrl} name={t.title} />
                      <span className="wr-season-one-title">{t.title}</span>
                      <span className="wr-season-one-sub">{t.artists.join(', ')}</span>
                      <span className="wr-season-one-when">{t.cycleName}{when ? ` · ${cycleWhen(when)}` : ''}</span>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}

          {crowned && (
            <div className="wr-season-chips wr-in" style={stagger(6)}>
              <span className="wr-season-chip wr-season-chip--crown">
                <Art src={crowned.imageUrl} name={crowned.name} round />
                {crowned.name} took Artist of the Cycle {crowned.wins}×
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Story chapters — the named cycles that meant something
// ---------------------------------------------------------------------------

const rankLabel = (rank) => (rank != null ? `#${rank}` : '—')

// The image the chapter is lit by: the album for a new-music chapter, the
// cycle's #1 otherwise.
function chapterBackdrop(chapter) {
  if (chapter.layout === 'release') return chapter.featured[0]?.album?.imageUrl
  return chapter.cycles.find(c => c.trackOfCycle?.imageUrl)?.trackOfCycle.imageUrl
}

function ChapterHead({ chapter, base = 0 }) {
  const first = chapter.cycles[0]
  const last = chapter.cycles.at(-1)
  const firstMonth = monthFmt.format(new Date(first.date))
  const lastMonth = monthFmt.format(new Date(last.date))
  return (
    <header className="wr-chapter-head">
      <div className="wr-in" style={stagger(base)}>
        <SeasonTimeline current={chapter.season} variant="chapter" />
        <p className="wr-chapter-eyebrow">
          Chapter {chapter.number} · {first.approx ? '≈ ' : ''}{firstMonth}
          {lastMonth !== firstMonth ? ` – ${lastMonth}` : ''} {shortYear(new Date(last.date))}
        </p>
      </div>
      {chapter.kicker && <p className="wr-chapter-kicker wr-in" style={stagger(base + 1)}>{chapter.kicker}</p>}
      <h2 className="wr-chapter-title wr-in" style={stagger(base + 2)}>{chapter.title}</h2>
      {chapter.body && <p className="wr-chapter-body wr-in" style={stagger(base + 3)}>{chapter.body}</p>}
    </header>
  )
}

function SongList({ songs, base, showCycle = false, cycles }) {
  return (
    <ol className="wr-chapter-songs">
      {songs.map((song, i) => (
        <li key={`${song.cycleId}-${song.title}`} className="wr-in" style={stagger(i, base)}>
          <span className="wr-chapter-rank">{rankLabel(song.rank)}</span>
          <Art src={song.imageUrl} name={song.title} />
          <span className="wr-chapter-song">
            <strong>{song.title}</strong>
            <em>
              {song.artists.join(', ')}
              {showCycle && cycles.length > 1 ? ` · ${cycles.find(c => c.cycleId === song.cycleId)?.cycleName ?? ''}` : ''}
            </em>
          </span>
        </li>
      ))}
    </ol>
  )
}

// A new album took over a cycle: the record, and how much of the chart it held.
function ReleaseChapter({ chapter }) {
  const artist = chapter.featured[0]
  const share = chapter.nominations ? artist.count / chapter.nominations : 0
  return (
    <div className="wr-chapter-split">
      <div className="wr-chapter-hero">
        <div className="wr-chapter-cover wr-pop" style={stagger(1)}>
          <Art src={artist.album?.imageUrl ?? artist.imageUrl} name={artist.album?.title ?? artist.name} />
        </div>
        <div className="wr-chapter-share wr-in" style={stagger(5)}>
          <span className="wr-chapter-share-num">{artist.count}<small>/{chapter.nominations}</small></span>
          <span className="wr-chapter-share-label">
            nominations were {artist.name}
            {artist.album && artist.album.count === artist.count ? <>, all from <strong>{artist.album.title}</strong></> : ''}
          </span>
          <span className="wr-chapter-meter" aria-hidden="true"><span style={{ width: `${share * 100}%` }} /></span>
        </div>
      </div>
      <div>
        <ChapterHead chapter={chapter} />
        <SongList songs={artist.songs.slice(0, 6)} base={6} showCycle cycles={chapter.cycles} />
        {artist.songs.length > 6 && (
          <p className="wr-chapter-more wr-in" style={stagger(12)}>+ {artist.songs.length - 6} more</p>
        )}
      </div>
    </div>
  )
}

// Two artists, one cycle: who took more of it.
function VersusChapter({ chapter }) {
  const [a, b] = chapter.featured
  const leader = a.count === b.count ? null : a.count > b.count ? a : b
  const cycle = chapter.cycles[0]
  return (
    <div className="wr-chapter-stack">
      <ChapterHead chapter={chapter} />
      <div className="wr-versus">
        {[a, b].map((side, i) => (
          <div key={side.name} className={`wr-versus-side ${leader === side ? 'is-leader' : ''} wr-pop`} style={stagger(i * 2, 4)}>
            <Art src={side.imageUrl} name={side.name} round />
            <span className="wr-versus-name">{side.name}</span>
            <span className="wr-versus-count">{side.count}</span>
            <span className="wr-versus-label">{side.count === 1 ? 'song' : 'songs'} that cycle</span>
            {side.songs[0] && (
              <span className="wr-versus-best">Best: “{side.songs[0].title}” {rankLabel(side.songs[0].rank)}</span>
            )}
          </div>
        ))}
        <span className="wr-versus-vs wr-pop" style={stagger(5)}>vs</span>
      </div>
      <p className="wr-chapter-verdict wr-in" style={stagger(8)}>
        {leader
          ? <><strong>{leader.name}</strong> took this round, {Math.max(a.count, b.count)} to {Math.min(a.count, b.count)}.</>
          : <>Dead even, {a.count} apiece.</>}
        {cycle.trackOfCycle && <> The #1: “{cycle.trackOfCycle.title}” by {cycle.trackOfCycle.artists.join(', ')}.</>}
      </p>
    </div>
  )
}

// A run of cycles, side by side.
function EraChapter({ chapter }) {
  return (
    <div className="wr-chapter-stack">
      <ChapterHead chapter={chapter} />
      <ol className="wr-era" style={{ '--n': chapter.cycles.length }}>
        {chapter.cycles.map((c, i) => (
          <li key={c.cycleId} className="wr-era-card wr-in" style={stagger(i, 4)}>
            <span className="wr-era-part">{String(i + 1).padStart(2, '0')}</span>
            <Art src={c.trackOfCycle?.imageUrl} name={c.trackOfCycle?.title ?? c.cycleName} />
            <span className="wr-era-cycle">{c.cycleName}</span>
            {c.trackOfCycle && (
              <span className="wr-era-one">
                <strong>{c.trackOfCycle.title}</strong>
                <em>{c.trackOfCycle.artists.join(', ')}</em>
              </span>
            )}
            {c.artistOfCycle && <span className="wr-era-aotc">Artist: {c.artistOfCycle.name}</span>}
          </li>
        ))}
      </ol>
      <p className="wr-chapter-verdict wr-in" style={stagger(4 + chapter.cycles.length)}>
        {plural(chapter.cycles.length, 'cycle')}, {plural(chapter.nominations, 'song')} nominated.
      </p>
    </div>
  )
}

// One cycle that mattered: its #1, the rest of its podium, its artist.
function MomentChapter({ chapter }) {
  const cycle = chapter.cycles[0]
  const one = cycle.trackOfCycle
  return (
    <div className="wr-chapter-split">
      <div className="wr-chapter-hero">
        <div className="wr-chapter-cover wr-pop" style={stagger(1)}>
          <Art src={one?.imageUrl} name={one?.title ?? cycle.cycleName} />
          <span className="wr-chapter-cover-tag">#1</span>
        </div>
        {one && (
          <p className="wr-chapter-caption wr-in" style={stagger(5)}>
            <strong>{one.title}</strong> {one.artists.join(', ')}
          </p>
        )}
      </div>
      <div>
        <ChapterHead chapter={chapter} />
        <h3 className="wr-season-label wr-in" style={stagger(5)}>The top of the chart</h3>
        <SongList songs={cycle.top} base={6} cycles={chapter.cycles} />
        {cycle.artistOfCycle && (
          <p className="wr-chapter-aotc wr-in" style={stagger(10)}>
            <Art src={cycle.artistOfCycle.imageUrl} name={cycle.artistOfCycle.name} round />
            <span>Artist of the Cycle <strong>{cycle.artistOfCycle.name}</strong></span>
          </p>
        )}
      </div>
    </div>
  )
}

const CHAPTER_LAYOUTS = {
  release: ReleaseChapter,
  versus: VersusChapter,
  era: EraChapter,
  moment: MomentChapter,
}

function ChapterSlide({ data, chapterKey }) {
  const chapter = data.chapters.find(c => c.key === chapterKey)
  const Layout = CHAPTER_LAYOUTS[chapter.layout] ?? MomentChapter
  const backdrop = chapterBackdrop(chapter)
  return (
    <div className={`wr-chapter wr-chapter--${chapter.season} wr-chapter--${chapter.layout}`}>
      {backdrop && <div className="wr-chapter-backdrop" style={{ backgroundImage: `url("${backdrop}")` }} aria-hidden="true" />}
      <Layout chapter={chapter} />
    </div>
  )
}

function BestNewArtistsSlide({ data }) {
  const artists = data.bestNewArtists
  return (
    <div className="wr-stack">
      <p className="wr-kicker wr-in" style={stagger(0)}>Fresh faces</p>
      <h2 className="wr-headline wr-in" style={stagger(1)}>Best New Artists</h2>
      <p className="wr-sub wr-in" style={stagger(2)}>
        {plural(artists.length, 'new name')} broke through in {data.year}.
      </p>

      <ol className="wr-portrait-grid wr-portrait-grid--bna">
        {artists.map((a, i) => (
          <li key={a.cycleId} className="wr-portrait wr-in" style={stagger(i, 3)}>
            <div className="wr-portrait-art">
              <Art src={a.imageUrl} name={a.name} round />
            </div>
            <span className="wr-portrait-name">{a.name}</span>
            <span className="wr-portrait-cycle">{a.cycleName}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

// One column of the finale card. Titles get two lines before they clamp —
// album names run long ("you seem pretty sad for a girl so in love"), and a
// single-line ellipsis would cut most of them off.
function SummaryList({ title, items, round = false }) {
  return (
    <div className="wr-summary-list">
      <h3>{title}</h3>
      <ol>
        {items.map((item, i) => (
          <li key={item.key}>
            <span className="wr-summary-rank">{i + 1}</span>
            <Art src={item.imageUrl} name={item.name} round={round} className="wr-summary-thumb" />
            <span className="wr-summary-text">
              <span className="wr-summary-name" title={item.name}>{item.name}</span>
              {item.sub && <span className="wr-summary-sub">{item.sub}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function SummarySlide({ data, onReplay }) {
  const topArtist = data.topArtists[0]
  return (
    <div className="wr-summary-wrap">
      <article className="wr-summary wr-pop" style={stagger(0)}>
        <div className="wr-summary-hero">
          <Art src={topArtist?.imageUrl} name={topArtist?.name} />
          <div className="wr-summary-brand">
            <span>CycleBoard</span>
            <strong>Wrapped {data.year}</strong>
          </div>
        </div>

        <div className="wr-summary-cols">
          <SummaryList
            title="Top Artists"
            items={data.topArtists.slice(0, 5).map(a => ({
              key: a.id, name: a.name, imageUrl: a.imageUrl, sub: plural(a.nominations, 'nom'),
            }))}
            round
          />
          <SummaryList
            title="Top Albums"
            items={data.topAlbums.slice(0, 5).map(a => ({
              key: a.id, name: a.title, imageUrl: a.imageUrl, sub: a.artist,
            }))}
          />
        </div>

        <div className="wr-summary-stats">
          <div><h3>Minutes</h3><strong>{data.totals.minutes.toLocaleString()}</strong></div>
          <div><h3>Songs</h3><strong>{data.totals.songs}</strong></div>
          <div><h3>Cycles</h3><strong>{data.tracksOfCycle.length}</strong></div>
        </div>

        <footer className="wr-summary-foot">
          {data.range.startCycleName} — {data.range.endCycleName}
        </footer>
      </article>

      <div className="wr-summary-actions wr-in" style={stagger(4)}>
        <button type="button" className="wr-btn" onClick={onReplay}>↺ Replay</button>
        <Link to="/wrapped" viewTransition className="wr-btn wr-btn--ghost">All Wrapped</Link>
      </div>
    </div>
  )
}

// Each slide is its own colour world, the way Wrapped changes palette on
// every card — and each edition has its own set of worlds, so 2024 doesn't
// play back in 2026's colours. Slides with nothing to show are dropped rather
// than faked.
function buildSlides(data) {
  const themes = editionTheme(data.year).slides
  const slides = [
    { key: 'intro', theme: 'intro', Component: IntroSlide },
    { key: 'numbers', theme: themes.numbers, Component: NumbersSlide },
  ]
  if (data.topArtists.length) {
    slides.push(
      { key: 'top-artist', theme: themes.topArtist, Component: TopArtistRevealSlide },
      { key: 'top-artists', theme: themes.topArtists, Component: TopArtistsSlide },
    )
  }
  if (data.topAlbums.length) {
    slides.push(
      { key: 'top-album', theme: themes.topAlbum, Component: TopAlbumRevealSlide },
      { key: 'top-albums', theme: themes.topAlbums, Component: TopAlbumsSlide },
    )
  }
  // The year in order, once the rankings are done: one slide per season
  // that had any cycles in it. Seasons share their own colours across every
  // edition, so winter always reads as winter.
  //
  // Each season is followed by its story chapters — the named cycles that
  // fell in it — so the story runs in calendar order.
  for (const season of data.seasons ?? []) {
    slides.push({
      key: `season-${season.key}`,
      theme: season.key,
      Component: (props) => <SeasonSlide {...props} seasonKey={season.key} />,
    })
    for (const chapter of (data.chapters ?? []).filter(c => c.season === season.key)) {
      slides.push({
        key: chapter.key,
        theme: 'chapter',
        Component: (props) => <ChapterSlide {...props} chapterKey={chapter.key} />,
      })
    }
  }
  if (data.tracksOfCycle.length) slides.push({ key: 'toc', theme: themes.toc, Component: TracksOfCycleSlide })
  if (data.artistsOfCycle.length) slides.push({ key: 'aoc', theme: themes.aoc, Component: ArtistsOfCycleSlide })
  if (data.bestNewArtists.length) slides.push({ key: 'bna', theme: themes.bna, Component: BestNewArtistsSlide })
  slides.push({ key: 'summary', theme: 'finale', Component: SummarySlide })
  return slides
}

// ---------------------------------------------------------------------------

// The route component only reads the year; the story below is keyed on it so
// moving between editions starts fresh on the intro rather than carrying the
// slide index across.
export default function WrappedView() {
  const { year } = useParams()
  const parsed = Number(year)
  if (!Number.isInteger(parsed)) return <StoryShell year={year} message={`There’s no Wrapped for “${year}”.`} />
  return <WrappedStory key={parsed} year={parsed} />
}

// Loading, error and not-found share the story's frame, so the morph from the
// gallery card still has somewhere to land while the data comes in.
function StoryShell({ year, loading = false, message }) {
  return (
    <div className="wrapped wr-theme-intro" style={{ viewTransitionName: wrappedTransitionName(year), ...editionStyle(year) }}>
      <div className="wr-grain" />
      <Link to="/wrapped" viewTransition className="wr-close wr-close--floating" aria-label="Back to all Wrapped">✕</Link>
      <div className="wr-status">
        {loading ? (
          <>
            <div className="wr-loader"><span /><span /><span /></div>
            <p>Wrapping up your year…</p>
          </>
        ) : (
          <>
            <p>{message}</p>
            <Link to="/wrapped" viewTransition className="wr-btn">All Wrapped</Link>
          </>
        )}
      </div>
    </div>
  )
}

function WrappedStory({ year }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, isPending, isError } = useQuery(wrappedQuery(year))
  const slides = useMemo(() => (data ? buildSlides(data) : []), [data])
  // ?slide=N opens straight onto a card (1-based, like the counter), so one
  // slide can be linked to on its own. Out-of-range values are clamped below.
  const [searchParams] = useSearchParams()
  const [requested, setIndex] = useState(() => Math.max(0, (Number(searchParams.get('slide')) || 1) - 1))

  const count = slides.length
  const index = Math.min(requested, Math.max(0, count - 1))
  const go = useCallback(
    (delta) => setIndex(i => Math.min(count - 1, Math.max(0, i + delta))),
    [count]
  )

  // Warm the gallery while the story plays. Closing morphs into the gallery
  // card for this year, and that only works if the card can render on the
  // first frame — a gallery still loading has no card to land on.
  useEffect(() => {
    queryClient.prefetchQuery(wrappedEditionsQuery())
  }, [queryClient])

  // The page takes over the screen, so the document underneath shouldn't
  // scroll along with it.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
      else if (e.key === 'Escape') navigate('/wrapped', { viewTransition: true })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, navigate])

  // Story-style taps: the left third steps back, anywhere else steps forward.
  // Controls and links keep their own behaviour.
  const onStageClick = (e) => {
    if (e.target.closest('a, button')) return
    if (window.getSelection()?.toString()) return
    const { left, width } = e.currentTarget.getBoundingClientRect()
    go(e.clientX - left < width / 3 ? -1 : 1)
  }

  if (isPending) return <StoryShell year={year} loading />
  if (isError || !data) {
    return (
      <StoryShell
        year={year}
        message={isError ? 'Couldn’t load this Wrapped. Try again in a moment.' : `There’s no Wrapped for ${year} yet.`}
      />
    )
  }

  const slide = slides[index]
  const { Component } = slide

  return (
    <div
      className={`wrapped wr-theme-${slide.theme}`}
      style={{ viewTransitionName: wrappedTransitionName(year), ...editionStyle(year) }}
      role="region"
      aria-roledescription="carousel"
      aria-label={`CycleBoard Wrapped ${year}`}
    >
      <div className="wr-shapes" aria-hidden="true">
        <span className="wr-shape wr-shape--a" />
        <span className="wr-shape wr-shape--b" />
        <span className="wr-shape wr-shape--c" />
      </div>
      <div className="wr-grain" aria-hidden="true" />

      <header className="wr-top">
        <div className="wr-progress" aria-hidden="true">
          {slides.map((s, i) => (
            <span key={s.key} className={`wr-progress-seg ${i < index ? 'is-done' : ''} ${i === index ? 'is-current' : ''}`}>
              <span />
            </span>
          ))}
        </div>
        <div className="wr-top-row">
          <span className="wr-top-brand">CycleBoard Wrapped <em>{year}</em></span>
          <span className="wr-top-count">{index + 1} / {count}</span>
          {/* Closing minimises back into the gallery rather than leaving
              Wrapped altogether — other years are one tap away from there. */}
          <Link to="/wrapped" viewTransition className="wr-close" aria-label="Minimise to all Wrapped">✕</Link>
        </div>
      </header>

      <main
        key={slide.key}
        className={`wr-stage wr-stage--${slide.key}`}
        onClick={onStageClick}
        aria-live="polite"
      >
        <Component data={data} onReplay={() => setIndex(0)} />
      </main>

      <nav className="wr-nav">
        <button type="button" className="wr-nav-btn" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous slide">←</button>
        <button type="button" className="wr-nav-btn" onClick={() => go(1)} disabled={index === count - 1} aria-label="Next slide">→</button>
      </nav>
    </div>
  )
}
