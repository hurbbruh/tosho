import { useEffect, useState } from 'react'
import type { FolderListing, Song } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { formatCount, formatTime } from '../format'
import type { StartOptions } from '../usePlayer'

type PlayRequest = (songs: Song[], startIndex: number, options?: StartOptions) => void

interface FoldersViewProps {
  folderId: string | null
  onOpenFolder: (id: string) => void
  onBack: () => void
  onPlay: PlayRequest
  currentSongId: string | null
  isPlaying: boolean
}

export function FoldersView({ folderId, onOpenFolder, onBack, onPlay, currentSongId, isPlaying }: FoldersViewProps) {
  const [listing, setListing] = useState<FolderListing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setListing(null)
    window.tosho
      .getFolders(folderId)
      .then((result) => {
        if (!cancelled) setListing(result)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load this folder.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [folderId, reloadKey])

  const dirs = listing?.entries.filter((entry) => entry.isDir) ?? []
  const files = listing?.entries.filter((entry) => !entry.isDir) ?? []
  const fileSongs: Song[] = files.map((entry) => ({
    id: entry.id,
    title: entry.title,
    album: entry.album ?? listing?.name ?? '',
    albumId: null,
    artist: entry.artist ?? 'Unknown artist',
    artistId: null,
    coverArt: entry.coverArt,
    track: null,
    duration: entry.duration,
    year: entry.year,
    genre: null
  }))

  return (
    <section className="page detail-page" aria-label="Folders">
      {folderId && (
        <button type="button" className="back-btn" onClick={onBack}>
          <Icon name="back" size={17} />
          <span>Back</span>
        </button>
      )}

      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1>{folderId ? (listing?.name ?? 'Folder') : 'Folders'}</h1>
          <p className="page-subtitle">
            {loading
              ? 'Opening folder…'
              : error
                ? 'This folder could not be loaded.'
                : `${formatCount(dirs.length, 'folder')} · ${formatCount(files.length, 'file')}`}
          </p>
        </div>
        {!loading && !error && fileSongs.length > 0 && (
          <button type="button" className="btn-primary" onClick={() => onPlay(fileSongs, 0)}>
            <Icon name="play" size={17} />
            <span>Play this folder</span>
          </button>
        )}
      </header>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Opening folder…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not open this folder"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : !listing || listing.entries.length === 0 ? (
        <StatePanel
          title={folderId ? 'This folder is empty' : 'No folders available'}
          message="Navidrome shows your music folders here. If this is empty, your server may hide folder browsing or the library scan is not finished."
        />
      ) : (
        <div className="folder-list">
          {dirs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="folder-row"
              onClick={() => onOpenFolder(entry.id)}
            >
              <span className="folder-icon">
                <Icon name="folders" size={20} />
              </span>
              <span className="folder-main">
                <span className="folder-title">{entry.title}</span>
                <span className="folder-sub">
                  {entry.songCount > 0 ? formatCount(entry.songCount, 'track') : 'Folder'}
                  {entry.artist ? ` · ${entry.artist}` : ''}
                </span>
              </span>
            </button>
          ))}
          {files.map((entry, index) => (
            <div className={`folder-row folder-file${currentSongId === entry.id ? ' is-current' : ''}`} key={entry.id}>
              <button
                type="button"
                className="folder-file-hit"
                onClick={() => onPlay(fileSongs, index)}
                title={`Play ${entry.title}`}
              >
                <Cover id={entry.coverArt} className="folder-cover" size={100} />
                <span className="folder-main">
                  <span className="folder-title">
                    {currentSongId === entry.id && isPlaying ? '▶ ' : ''}
                    {entry.title}
                  </span>
                  <span className="folder-sub">
                    {[entry.artist, entry.album].filter(Boolean).join(' · ') || 'Audio file'}
                  </span>
                </span>
                <span className="track-duration" aria-hidden="true">
                  {formatTime(entry.duration)}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
