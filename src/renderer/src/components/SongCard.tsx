import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Song, SongInfo } from '../../../shared/types'
import { formatTime, imageProxyUrl } from '../format'
import { Cover } from './Cover'
import { Icon } from './Icon'

interface SongCardProps {
  song: Song
  onClose: () => void
}

export function SongCard({ song, onClose }: SongCardProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [info, setInfo] = useState<SongInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setFailed(false)
    setInfo(null)
    window.tosho
      .getSongInfo(song.title, song.artist)
      .then((result) => {
        if (alive) setInfo(result)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [song.title, song.artist])

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const meta = [song.album, song.year ? String(song.year) : null, (song.genre ?? '').trim() || null]
    .filter(Boolean)
    .join(' · ')
  const facts = [song.streamUrl ? 'Live stream' : formatTime(song.duration), song.starred ? 'Favorite' : null]
    .filter(Boolean)
    .join(' · ')

  return createPortal(
    <div
      className="modal-backdrop song-card-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal song-card" role="dialog" aria-modal="true" aria-label={`Song card: ${song.title}`}>
        <div className="song-card-head">
          <Cover id={song.coverArt} className="song-card-cover" size={300} />
          <div className="song-card-heading">
            <p className="eyebrow">Song card</p>
            <h2>{song.title}</h2>
            <p className="song-card-artist">{song.artist}</p>
            {meta && <p className="modal-sub">{meta}</p>}
            <p className="song-card-facts">{facts}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close song card"
            title="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="song-card-body">
          {loading ? (
            <p className="song-card-note" role="status">
              <Icon name="spinner" size={16} className="icon-spin" />
              <span>Looking for background information…</span>
            </p>
          ) : info?.found ? (
            <>
              {info.imageUrl && (
                <img className="song-card-image" src={imageProxyUrl(info.imageUrl)} alt="" loading="lazy" />
              )}
              <p className="song-card-summary">{info.summary}</p>
              <div className="song-card-source">
                <span>Source: {info.source}</span>
                {info.sourceUrl && (
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => void window.tosho.openExternal(info.sourceUrl as string)}
                  >
                    Read on {info.source}
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="song-card-note">
              {failed
                ? 'Could not look up background information right now.'
                : 'No background information was found for this song.'}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
