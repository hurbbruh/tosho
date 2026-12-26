import { formatTime } from '../format'
import type { PlayerState } from '../usePlayer'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { useSongMenu } from './SongMenu'

interface QueuePanelProps {
  player: PlayerState
  onClose: () => void
  onOpenArtist?: (id: string) => void
}

export function QueuePanel({ player, onClose, onOpenArtist }: QueuePanelProps) {
  const { queue, index } = player
  const upcoming = queue.slice(index + 1)
  const { openSongMenu } = useSongMenu()

  return (
    <aside className="side-panel" aria-label="Queue">
      <header className="side-panel-head">
        <div>
          <p className="eyebrow">Now playing</p>
          <h2>Queue</h2>
        </div>
        <div className="side-panel-actions">
          {queue.length > 0 && (
            <button type="button" className="icon-btn" onClick={player.clearQueue} title="Clear queue" aria-label="Clear queue">
              <Icon name="trash" size={18} />
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} title="Close queue" aria-label="Close queue">
            <Icon name="close" size={19} />
          </button>
        </div>
      </header>

      {queue.length === 0 ? (
        <div className="side-panel-empty">
          <Icon name="queue" size={26} />
          <p>The queue is empty.</p>
          <span>Play an album or a playlist to fill it.</span>
        </div>
      ) : (
        <div className="queue-list">
          <p className="queue-section-label">Playing now</p>
          {player.currentSong && (
            <div
              className="queue-row is-current"
              onContextMenu={(event) => {
                event.preventDefault()
                openSongMenu(event, player.currentSong as NonNullable<typeof player.currentSong>)
              }}
            >
              <Cover id={player.currentSong.coverArt} className="queue-cover" size={120} />
              <div className="queue-info">
                <span className="queue-title">{player.currentSong.title}</span>
                <span className="queue-sub">
                  {onOpenArtist && player.currentSong.artistId ? (
                    <button
                      type="button"
                      className="queue-artist-link"
                      onClick={() => onOpenArtist(player.currentSong?.artistId as string)}
                      title={`Go to artist: ${player.currentSong.artist}`}
                    >
                      {player.currentSong.artist}
                    </button>
                  ) : (
                    player.currentSong.artist
                  )}
                </span>
              </div>
              <span className="queue-time">{formatTime(player.duration || player.currentSong.duration)}</span>
            </div>
          )}

          <p className="queue-section-label">
            Next up{upcoming.length > 0 ? ` · ${upcoming.length}` : ''}
            {player.autoDjActive ? ' · Auto DJ fills the end' : ''}
          </p>
          {upcoming.length === 0 ? (
            <p className="queue-empty-note">No tracks after this one.</p>
          ) : (
            upcoming.map((song, offset) => {
              const queueIndex = index + 1 + offset
              const originalIndex = queueIndex
              return (
                <div
                  className="queue-row"
                  key={`${song.id}-${queueIndex}`}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    openSongMenu(event, song)
                  }}
                >
                  <button
                    type="button"
                    className="queue-hit"
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest('.queue-artist-hit') && song.artistId) {
                        onOpenArtist?.(song.artistId)
                        return
                      }
                      player.playAt(queueIndex)
                    }}
                    title={`Play ${song.title}`}
                  >
                    <Cover id={song.coverArt} className="queue-cover" size={120} />
                    <span className="queue-info">
                      <span className="queue-title">{song.title}</span>
                      <span className="queue-sub">
                        {onOpenArtist && song.artistId ? (
                          <span
                            className="queue-artist-hit"
                            role="button"
                            tabIndex={0}
                            title={`Go to artist: ${song.artist}`}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                event.stopPropagation()
                                onOpenArtist(song.artistId as string)
                              }
                            }}
                          >
                            {song.artist}
                          </span>
                        ) : (
                          song.artist
                        )}
                      </span>
                    </span>
                  </button>
                  <div className="queue-row-actions">
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => player.moveInQueue(originalIndex, originalIndex - 1)}
                      disabled={offset === 0}
                      title="Move up"
                      aria-label={`Move ${song.title} up`}
                    >
                      <Icon name="up" size={15} />
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => player.moveInQueue(originalIndex, originalIndex + 1)}
                      disabled={offset === upcoming.length - 1}
                      title="Move down"
                      aria-label={`Move ${song.title} down`}
                    >
                      <Icon name="down" size={15} />
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => player.removeFromQueue(queueIndex)}
                      title="Remove from queue"
                      aria-label={`Remove ${song.title} from queue`}
                    >
                      <Icon name="close" size={15} />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}
    </aside>
  )
}
