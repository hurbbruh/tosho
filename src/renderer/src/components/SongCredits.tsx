import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import type { Song } from '../../../shared/types'
import { formatTime } from '../format'
import { Icon } from './Icon'

interface SongCreditsProps {
  song: Song
  onClose: () => void
}

export function SongCredits({ song, onClose }: SongCreditsProps): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null)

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

  const duration = song.streamUrl ? 'Live stream' : formatTime(song.duration)
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Artist', value: song.artist },
    { label: 'Album', value: song.album },
    { label: 'Year', value: song.year ? String(song.year) : '' },
    { label: 'Track number', value: song.track ? String(song.track) : '' },
    { label: 'Genre', value: song.genre ?? '' },
    { label: 'Duration', value: duration }
  ].filter((row) => row.value.trim() !== '')

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="Track credits">
        <div className="modal-head">
          <h2>{song.title}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close track credits"
            title="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <dl className="song-credits-list" style={{ margin: '14px 0 18px', display: 'grid', gap: '8px' }}>
          {rows.map((row) => (
            <div
              key={row.label}
              style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '10px', alignItems: 'baseline' }}
            >
              <dt className="eyebrow" style={{ margin: 0 }}>
                {row.label}
              </dt>
              <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="confirm-actions">
          <button ref={closeRef} type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
