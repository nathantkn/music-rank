import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { wrappedEditionsQuery } from '../lib/api'
import { initial } from '../lib/artists'
import { wrappedTransitionName, editionStyle } from '../lib/wrapped'
import '../styles/WrappedGallery.css'

function Thumb({ src, name, round = false }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`wg-thumb ${round ? 'wg-thumb--round' : ''}`}>
      {src && !failed
        ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
        : <span>{initial(name)}</span>}
    </span>
  )
}

// A tilted wall of the year's #1 covers — the card's artwork. Short years
// repeat their covers so the wall never has holes in it.
function CoverWall({ covers }) {
  if (!covers.length) return <div className="wg-wall wg-wall--empty" aria-hidden="true" />
  const tiles = Array.from({ length: 12 }, (_, i) => covers[i % covers.length])
  return (
    <div className="wg-wall" aria-hidden="true">
      <div className="wg-wall-grid">
        {tiles.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}
      </div>
    </div>
  )
}

function EditionCard({ edition, featured = false }) {
  const { year, range, totals, topArtist, topAlbum, isCurrent, covers } = edition
  return (
    <Link
      to={`/wrapped/${year}`}
      viewTransition
      className={`wg-card ${featured ? 'wg-card--featured' : ''}`}
      style={{ viewTransitionName: wrappedTransitionName(year), ...editionStyle(year) }}
      aria-label={`Play CycleBoard Wrapped ${year}`}
    >
      <div className="wg-card-art">
        <CoverWall covers={covers} />
        <div className="wg-card-year" aria-hidden="true">{year}</div>
      </div>

      <div className="wg-card-body">
        <div className="wg-card-tags">
          <span className="wg-tag wg-tag--range">{range.startCycleName} — {range.endCycleName}</span>
        </div>

        <h2 className="wg-card-title">
          <span>Wrapped</span> {year}
        </h2>

        <dl className="wg-card-stats">
          <div><dt>Cycles</dt><dd>{totals.cycles}</dd></div>
          <div><dt>Songs</dt><dd>{totals.songs}</dd></div>
          <div><dt>Minutes</dt><dd>{totals.minutes.toLocaleString()}</dd></div>
        </dl>

        <div className="wg-card-tops">
          {topArtist && (
            <div className="wg-top">
              <Thumb src={topArtist.imageUrl} name={topArtist.name} round />
              <div>
                <span className="wg-top-label">Top artist</span>
                <span className="wg-top-name">{topArtist.name}</span>
              </div>
            </div>
          )}
          {topAlbum && (
            <div className="wg-top">
              <Thumb src={topAlbum.imageUrl} name={topAlbum.title} />
              <div>
                <span className="wg-top-label">Top album</span>
                <span className="wg-top-name">{topAlbum.title}</span>
              </div>
            </div>
          )}
        </div>

        <span className="wg-play">
          <span className="wg-play-icon">▶</span>
          {isCurrent ? 'Play your year' : `Replay ${year}`}
        </span>
      </div>
    </Link>
  )
}

export default function WrappedGallery() {
  const { data: editions, isPending, isError } = useQuery(wrappedEditionsQuery())
  const [latest, ...past] = editions ?? []

  return (
    // The page itself wears the newest edition's colours; each card below
    // overrides them with its own.
    <section className="wg" style={latest ? editionStyle(latest.year) : undefined}>
      <div className="wg-glow" aria-hidden="true" />

      <header className="wg-head">
        <p className="wg-kicker">CycleBoard</p>
        <h1 className="wg-title">Wrapped</h1>
        <p className="wg-lede">
          Every year of the charts, wrapped up. Pick a year to play it back.
        </p>
      </header>

      {isPending ? (
        <div className="wg-card wg-card--featured wg-card--skeleton" />
      ) : isError ? (
        <p className="wg-empty">Couldn’t load Wrapped right now. Try again in a moment.</p>
      ) : !latest ? (
        <p className="wg-empty">No Wrapped yet. Check back at the end of the year.</p>
      ) : (
        <>
          <EditionCard edition={latest} featured />

          <h3 className="wg-section">Past years</h3>
          {past.length ? (
            <div className="wg-grid">
              {past.map(edition => (
                <EditionCard key={edition.year} edition={edition} />
              ))}
            </div>
          ) : (
            <div className="wg-placeholder">
              <span className="wg-placeholder-icon" aria-hidden="true">✦</span>
              <p>Earlier years will be collected here as they’re wrapped.</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
