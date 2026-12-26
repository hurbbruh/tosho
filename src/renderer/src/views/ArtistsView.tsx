import { useEffect, useState } from 'react'
import type { Artist } from '../../../shared/types'
import { ArtistAvatar } from '../components/ArtistAvatar'
import { StatePanel } from '../components/StatePanel'
import { formatCount } from '../format'

interface ArtistsViewProps {
  onOpenArtist: (id: string) => void
}

export function ArtistsView({ onOpenArtist }: ArtistsViewProps) {
  const [artists, setArtists] = useState<Artist[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    window.tosho
      .getArtists()
      .then((list) => {
        if (!cancelled) setArtists(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load artists.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  return (
    <section className="page" aria-labelledby="artists-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">Library</p>
          <h1 id="artists-title">Artists</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your artists…'
              : error
                ? 'Your artists could not be loaded.'
                : `${formatCount(artists.length, 'artist')} in your library`}
          </p>
        </div>
      </header>

      {loading ? (
        <div className="artist-grid" aria-hidden="true">
          {Array.from({ length: 10 }, (_, index) => (
            <div className="artist-card artist-card-skeleton" key={index}>
              <div className="skeleton skeleton-avatar" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line skeleton-line-short" />
            </div>
          ))}
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load artists"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : artists.length === 0 ? (
        <StatePanel
          title="No artists yet"
          message="Artists come from the tags in your music files. Add music to Navidrome and run a scan."
        />
      ) : (
        <div className="artist-grid">
          {artists.map((artist) => (
            <button
              type="button"
              className="artist-card"
              key={artist.id}
              onClick={() => onOpenArtist(artist.id)}
            >
              <span className="artist-avatar-wrap">
                <ArtistAvatar artist={artist} className="artist-card-avatar" />
              </span>
              <span className="artist-name">{artist.name}</span>
              <span className="artist-meta">{formatCount(artist.albumCount, 'album')}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
