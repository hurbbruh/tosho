import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { MiniCommand, MiniPlayerState } from '../../shared/types'
import { Cover } from './components/Cover'
import { Icon } from './components/Icon'
import { formatTime } from './format'

const EMPTY: MiniPlayerState = {
  title: 'Nothing playing',
  artist: '',
  album: '',
  coverArt: null,
  songId: null,
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  shuffleActive: false,
  repeatMode: 'off',
  hasSong: false,
  canShuffle: false,
  colors: {
    bg: '#0f0b16',
    surface: '#1a1226',
    border: 'rgba(255, 255, 255, 0.08)',
    text: '#f5eefb',
    muted: '#a99bb8',
    accent: '#ffb454',
    accentStrong: '#ffc873',
    accentInk: '#2a1608'
  }
}

function send(command: MiniCommand): void {
  window.tosho.sendMiniCommand(command)
}

type MiniFormat = 'wide' | 'compact' | 'tall'

export function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState>(EMPTY)
  const [seeking, setSeeking] = useState<number | null>(null)
  const [format, setFormat] = useState<MiniFormat>('compact')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const off = window.tosho.onMiniState((next) => setState(next))
    window.tosho.miniReady()
    return off
  }, [])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const update = (): void => {
      const width = el.clientWidth
      const height = el.clientHeight
      const aspect = width / Math.max(1, height)
      if (aspect >= 2.9 && width >= 480) setFormat('wide')
      else if (width < 300 || height > width * 1.1) setFormat('tall')
      else setFormat('compact')
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const c = state.colors
  const vars = {
    '--mini-bg': c.bg,
    '--mini-surface': c.surface,
    '--mini-border': c.border,
    '--mini-text': c.text,
    '--mini-muted': c.muted,
    '--mini-accent': c.accent,
    '--mini-accent-strong': c.accentStrong,
    '--mini-accent-ink': c.accentInk
  } as CSSProperties

  const duration = state.duration > 0 ? state.duration : 0
  const progress = duration > 0 ? Math.min(100, Math.max(0, (state.currentTime / duration) * 100)) : 0
  const playLabel = state.isPlaying ? 'Pause' : 'Play'
  const playIcon = state.isBuffering ? 'spinner' : state.isPlaying ? 'pause' : 'play'
  const repeatLabel =
    state.repeatMode === 'one' ? 'Song loop' : state.repeatMode === 'all' ? 'Playlist loop' : 'Loop'

  return (
    <div ref={rootRef} className="mini-player" data-format={format} style={vars}>
      <div className="mini-bar">
        <span className="mini-grip" aria-hidden="true">
          ⋯⋯
        </span>
        <div className="mini-window-buttons">
          <button
            type="button"
            className="mini-win-btn"
            onClick={() => void window.tosho.showMainWindow()}
            aria-label="Show tosho"
            title="Show tosho"
          >
            <Icon name="home" size={14} />
          </button>
          <button
            type="button"
            className="mini-win-btn"
            onClick={() => void window.tosho.closeMiniplayer()}
            aria-label="Close miniplayer"
            title="Close miniplayer"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="mini-cover">
        <Cover id={state.coverArt} className="mini-cover-img" size={300} alt={state.hasSong ? `${state.title} cover` : ''} />
      </div>

      <div className="mini-info">
        <span className="mini-title" title={state.title}>
          {state.title}
        </span>
        <span className="mini-artist" title={state.artist}>
          {state.artist || (state.hasSong ? '' : 'Choose a song in tosho')}
        </span>
      </div>

      <div className="mini-progress">
        <span className="mini-time">{formatTime(state.currentTime)}</span>
        <input
          className="range mini-range"
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.05}
          value={seeking ?? Math.min(state.currentTime, duration > 0 ? duration : 1)}
          onChange={(event) => {
            const value = Number(event.target.value)
            setSeeking(value)
            send({ action: 'seek', value })
          }}
          onPointerUp={() => setSeeking(null)}
          onPointerCancel={() => setSeeking(null)}
          onBlur={() => setSeeking(null)}
          disabled={!state.hasSong || duration <= 0}
          style={{ '--progress': `${progress}%` } as CSSProperties}
          aria-label="Seek"
        />
        <span className="mini-time">{formatTime(duration)}</span>
      </div>

      <div className="mini-controls">
        <button
          type="button"
          className={`mini-btn${state.shuffleActive ? ' is-on' : ''}`}
          onClick={() => send({ action: 'toggleShuffle' })}
          disabled={!state.hasSong || !state.canShuffle}
          aria-label="Shuffle"
          aria-pressed={state.shuffleActive}
          title="Shuffle"
        >
          <Icon name="shuffle" size={17} />
        </button>
        <button
          type="button"
          className="mini-btn"
          onClick={() => send({ action: 'previous' })}
          disabled={!state.hasSong}
          aria-label="Previous track"
          title="Previous track"
        >
          <Icon name="previous" size={18} />
        </button>
        <button
          type="button"
          className="mini-btn mini-play"
          onClick={() => send({ action: 'toggle' })}
          disabled={!state.hasSong}
          aria-label={playLabel}
          title={playLabel}
        >
          <Icon name={playIcon} size={19} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
        </button>
        <button
          type="button"
          className="mini-btn"
          onClick={() => send({ action: 'next' })}
          disabled={!state.hasSong}
          aria-label="Next track"
          title="Next track"
        >
          <Icon name="next" size={18} />
        </button>
        <button
          type="button"
          className={`mini-btn mini-repeat${state.repeatMode !== 'off' ? ' is-on' : ''}`}
          onClick={() => send({ action: 'cycleRepeat' })}
          disabled={!state.hasSong}
          aria-label={repeatLabel}
          aria-pressed={state.repeatMode !== 'off'}
          title={repeatLabel}
        >
          <Icon name="loop" size={17} />
          {state.repeatMode === 'one' && <span className="mini-repeat-badge">1</span>}
        </button>
        <div className="mini-volume">
          <Icon name="volume" size={15} />
          <input
            className="range mini-range mini-volume-range"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={state.volume}
            onChange={(event) => send({ action: 'setVolume', value: Number(event.target.value) })}
            style={{ '--progress': `${Math.round(state.volume * 100)}%` } as CSSProperties}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  )
}
