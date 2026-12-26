import type { PlayerState } from '../usePlayer'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { formatTime } from '../format'

interface PhoneMiniPlayerProps {
  player: PlayerState
  onExpand: () => void
  onClose: () => void
}

export function PhoneMiniPlayer({ player, onExpand, onClose }: PhoneMiniPlayerProps) {
  const song = player.currentSong
  if (!song) return null
  const duration = player.duration || song.duration || 0
  const progress = duration > 0 ? Math.min(100, Math.max(0, (player.currentTime / duration) * 100)) : 0
  const playIcon = player.isBuffering ? 'spinner' : player.isPlaying ? 'pause' : 'play'
  const playLabel = player.isPlaying ? 'Pause' : 'Play'

  return (
    <div className="phone-mini" role="region" aria-label="Mini player">
      <button type="button" className="phone-mini-main" onClick={onExpand} aria-label="Open full player">
        <Cover id={song.coverArt} className="phone-mini-cover" size={120} alt="" />
        <span className="phone-mini-text">
          <strong>{song.title}</strong>
          <span>
            {song.artist}
            {duration > 0 ? ` · ${formatTime(player.currentTime)} / ${formatTime(duration)}` : ''}
          </span>
        </span>
      </button>
      <div className="phone-mini-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="phone-mini-controls">
        <button
          type="button"
          className="icon-btn"
          onClick={() => player.previous()}
          aria-label="Previous track"
          title="Previous track"
        >
          <Icon name="previous" size={18} />
        </button>
        <button
          type="button"
          className="icon-btn phone-mini-play"
          onClick={() => player.toggle()}
          aria-label={playLabel}
          title={playLabel}
        >
          <Icon name={playIcon} size={20} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => player.next()}
          aria-label="Next track"
          title="Next track"
        >
          <Icon name="next" size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close mini player"
          title="Close mini player"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
  )
}
