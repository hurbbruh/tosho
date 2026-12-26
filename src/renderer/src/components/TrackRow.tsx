import { memo, useState } from 'react'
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
  const isPhoneApp = document.documentElement.classList.contains('is-ios')

  return (
    <div
      className={`track-item${isCurrent ? ' is-current' : ''}`}
      onContextMenu={(event) => {
        event.preventDefault()
        openSongMenu(event, song)
      }}
    >
      <button
        type="button"
        className="track-item-hit"
        onClick={(event) => {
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
