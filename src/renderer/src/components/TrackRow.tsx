import { memo, useEffect, useRef, useState } from 'react'
import type { Song } from '../../../shared/types'
import { formatTime } from '../format'
import { songFlags } from '../flags'
import { useCatPersonality, useStats } from '../stats'
import { songWeight, weightHint, weightTier } from '../weight'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { SongCard } from './SongCard'
import { SongInstallButton } from './SongInstallButton'
import { useSongMenu } from './SongMenu'

interface TrackRowProps {
  song: Song
  index: number
  isCurrent: boolean
  isPlaying: boolean
  onPlay: () => void
  showAlbum?: boolean
  onStarChange?: (songId: string, starred: boolean) => void
  actions?: React.ReactNode
}

function TrackRowBase({
  song,
  isCurrent,
  isPlaying,
  onPlay,
  showAlbum = false,
  onStarChange,
  actions
}: TrackRowProps) {
  const subtitle = [song.artist, showAlbum ? song.album : null].filter(Boolean).join(' · ')
  const genre = (song.genre ?? '').trim()
  const stats = useStats()
  const catPersonality = useCatPersonality()
  const stat = stats[song.id]
  const weight = songWeight(song, stat)
  const tier = weightTier(weight)
  const flags = songFlags(song, stat, catPersonality)
  const { openSongMenu } = useSongMenu()
  const [cardOpen, setCardOpen] = useState(false)
  const [pressing, setPressing] = useState(false)
  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const pressTimer = useRef(0)
  const pressStart = useRef<{ x: number; y: number } | null>(null)
  const pressFired = useRef(false)

  function cancelPress(): void {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = 0
    }
    pressStart.current = null
    setPressing(false)
  }

  useEffect(() => {
    return () => {
      if (pressTimer.current) window.clearTimeout(pressTimer.current)
    }
  }, [])

  function startPress(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const target = event.target as Element | null
    if (target?.closest('button:not(.track-item-hit), input, a, select, textarea, [role="button"]:not(.track-title-hit)')) return
    pressFired.current = false
    cancelPress()
    const x = event.clientX
    const y = event.clientY
    pressStart.current = { x, y }
    setPressing(true)
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = 0
      pressStart.current = null
      pressFired.current = true
      setPressing(false)
      openSongMenu({ clientX: x, clientY: y, currentTarget: null, preventDefault: () => undefined }, song)
    }, 500)
  }

  function movePress(event: React.PointerEvent<HTMLDivElement>): void {
    const start = pressStart.current
    if (!start) return
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) cancelPress()
  }

  return (
    <div
      className={`track-item${isCurrent ? ' is-current' : ''}${pressing ? ' is-pressing' : ''}`}
      onPointerDown={startPress}
      onPointerMove={movePress}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
      onContextMenu={(event) => {
        event.preventDefault()
        cancelPress()
        pressFired.current = false
        openSongMenu(event, song)
      }}
    >
      <button
        type="button"
        className="track-item-hit"
        onClick={(event) => {
          if (pressFired.current) {
            pressFired.current = false
            event.preventDefault()
            return
          }
          if (!isPhoneApp && (event.target as HTMLElement).closest('.track-title-hit')) {
            setCardOpen(true)
            return
          }
          onPlay()
        }}
        title={`Play ${song.title}`}
      >
        <span className="track-leading" aria-hidden="true">
          <span className="track-art">
            <Cover id={song.coverArt} className="track-cover" size={100} />
            {isCurrent ? (
              <span className="track-art-overlay is-bars">
                <span className={`track-bars${isPlaying ? ' is-animating' : ''}`}>
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            ) : (
              <span className="track-art-overlay track-play">
                <Icon name="play" size={16} />
              </span>
            )}
          </span>
        </span>
        <span className="track-main">
          <span className="track-title-line">
            <span
              className="track-title track-title-hit"
              role={isPhoneApp ? undefined : 'button'}
              tabIndex={isPhoneApp ? undefined : 0}
              title={`Open the song card for ${song.title}`}
              onKeyDown={(event) => {
                if (!isPhoneApp && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  event.stopPropagation()
                  setCardOpen(true)
                }
              }}
            >
              {song.title}
            </span>
            {genre && (
              <span className="track-flag track-flag-genre" title={`Genre: ${genre}`}>
                {genre}
              </span>
            )}
            {flags.hiddenGem && (
              <span className="track-flag track-flag-gem" title="Hidden gem: high listen weight and no plays yet">
                ✦ Hidden gem
              </span>
            )}
            {flags.catPick && (
              <span className="track-flag track-flag-cat" title="Tosho would pick this song">
                Cat's pick
              </span>
            )}
          </span>
          {subtitle ? <span className="track-sub">{subtitle}</span> : null}
        </span>
        {!song.streamUrl && (
          <span
            className={`track-weight is-${tier}`}
            title={weightHint(song, weight)}
            aria-label={`Listen weight ${weight} of 100`}
          >
            {weight}
          </span>
        )}
        <span className="track-duration" aria-hidden="true">
          {song.streamUrl ? 'LIVE' : formatTime(song.duration)}
        </span>
      </button>
      <SongInstallButton song={song} />
      {actions}
      {onStarChange && !song.streamUrl && (
        <button
          type="button"
          className={`row-star${song.starred ? ' is-on' : ''}`}
          onClick={() => onStarChange(song.id, !song.starred)}
          aria-label={song.starred ? `Remove ${song.title} from favorites` : `Add ${song.title} to favorites`}
          title={song.starred ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Icon name="star" size={17} />
        </button>
      )}
      <button
        type="button"
        className="row-more"
        onClick={(event) => {
          event.stopPropagation()
          openSongMenu(event, song, event.currentTarget)
        }}
        aria-label={`More options for ${song.title}`}
        aria-haspopup="menu"
        title="More options"
      >
        <Icon name="more" size={20} />
      </button>
      {cardOpen && <SongCard song={song} onClose={() => setCardOpen(false)} />}
    </div>
  )
}

export const TrackRow = memo(TrackRowBase)
