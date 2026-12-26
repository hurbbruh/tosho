import { useEffect, useState } from 'react'
import type { Album, AlbumListType } from '../../../shared/types'
import { AlbumCard } from '../components/AlbumCard'
import { StatePanel } from '../components/StatePanel'
import { formatCount } from '../format'

const SORT_OPTIONS: Array<{ value: AlbumListType; label: string }> = [
  { value: 'newest', label: 'Recently added' },
  { value: 'recent', label: 'Recently played' },
  { value: 'alphabeticalByName', label: 'Album name A–Z' },
  { value: 'alphabeticalByArtist', label: 'Artist name A–Z' }
]

interface AlbumsViewProps {
  onOpenAlbum: (id: string) => void
}

export function AlbumsView({ onOpenAlbum }: AlbumsViewProps) {
  const [sort, setSort] = useState<AlbumListType>('newest')
  const [albums, setAlbums] = useState<Album[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    window.tosho
      .getAlbums(sort)
      .then((list) => {
        if (!cancelled) setAlbums(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load albums.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [sort, reloadKey])

  return (
    <section className="page" aria-labelledby="albums-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">Library</p>
          <h1 id="albums-title">Albums</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your collection…'
              : error
                ? 'Your collection could not be loaded.'
                : `${formatCount(albums.length, 'album')} in your library`}
          </p>
        </div>

        <label className="select-wrap">
          <span className="visually-hidden">Sort albums</span>
          <select
            className="sort-select"
            value={sort}
            onChange={(event) => setSort(event.target.value as AlbumListType)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      {loading ? (
        <div className="album-grid" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <div className="album-card album-card-skeleton" key={index}>
              <div className="skeleton skeleton-art" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line skeleton-line-short" />
            </div>
          ))}
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load albums"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : albums.length === 0 ? (
        <StatePanel
          title="No albums yet"
          message="Add music to your Navidrome library and run a scan. Your albums will show up here."
        />
      ) : (
        <div className="album-grid">
          {albums.map((album) => (
            <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
          ))}
        </div>
      )}
    </section>
  )
}
