import { useEffect, useState } from 'react'
import type { Genre } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { formatCount } from '../format'

interface GenresViewProps {
  onOpenGenre: (name: string) => void
  genreVersion?: number
}

export function GenresView({ onOpenGenre, genreVersion = 0 }: GenresViewProps) {
  const [genres, setGenres] = useState<Genre[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    window.tosho
      .getGenres()
      .then((list) => {
        if (!cancelled) setGenres(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load genres.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey, genreVersion])

  return (
    <section className="page" aria-labelledby="genres-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1 id="genres-title">Genres</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading genres…'
              : error
                ? 'Genres could not be loaded.'
                : `${formatCount(genres.length, 'genre')} in your library`}
          </p>
        </div>
      </header>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading genres…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load genres"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : genres.length === 0 ? (
        <StatePanel
          title="No genres yet"
          message="Genres come from the tags in your music files. Add genre tags in Navidrome or your files and scan again."
        />
      ) : (
        <div className="genre-grid">
          {genres.map((genre) => (
            <button
              key={genre.name}
              type="button"
              className="genre-card"
              onClick={() => onOpenGenre(genre.name)}
            >
              <span className="genre-card-name">{genre.name}</span>
              <span className="genre-card-meta">
                {formatCount(genre.songCount, 'track')} · {formatCount(genre.albumCount, 'album')}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
