import type { CSSProperties } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings } from '../../../shared/types'
import { formatTime } from '../format'
import type { PlayerState, SleepOption } from '../usePlayer'
import { emitStarChanged, onStarChanged } from '../starEvents'
import { BlackCat } from './BlackCat'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { SleepTimerButton } from './SleepTimerButton'
import { SongCard } from './SongCard'
import { useSongMenu } from './SongMenu'
import { Visualizer, VisualizerOverlay } from './Visualizer'

interface PlayerBarProps {
  player: PlayerState
  settings: AppSettings
  onSettingsChange: (patch: Partial<AppSettings>) => void | Promise<void>
  onOpenQueue: () => void
  onOpenLyrics: () => void
  onOpenCast: () => void
  onOpenMiniplayer: () => void
  onOpenArtist: (id: string) => void
  onOpenAlbum: (id: string) => void
  castActive?: boolean
  queueOpen?: boolean
  lyricsOpen?: boolean
  phone?: boolean
  onOpenNowPlaying?: () => void
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function usePresence(visible: boolean, duration = 520): { rendered: boolean; leaving: boolean } {
  const [rendered, setRendered] = useState(visible)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (visible) {
      setRendered(true)
      setLeaving(false)
      return
    }
    if (!rendered) return
    setLeaving(true)
    const timer = window.setTimeout(() => {
      setRendered(false)
      setLeaving(false)
    }, duration)
    return () => window.clearTimeout(timer)
  }, [visible, rendered, duration])

  return { rendered, leaving }
}

function vanishClass(leaving: boolean): string {
  return leaving ? ' twinkle-out' : ''
}

export function PlayerBar({
  player,
  settings,
  onSettingsChange,
  onOpenQueue,
  onOpenLyrics,
  onOpenCast,
  onOpenMiniplayer,
  onOpenArtist,
  castActive = false,
  queueOpen = false,
  lyricsOpen = false,
  phone = false,
  onOpenNowPlaying
}: PlayerBarProps) {
  const {
    currentSong,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    error,
    shuffleActive,
    autoDjActive,
    repeatMode,
    sleepRemaining,
    sleepAtTrackEnd
  } = player
  const hasSong = currentSong !== null
  const { openSongMenu } = useSongMenu()
  const [sleepOpen, setSleepOpen] = useState(false)
  const sleepWrapRef = useRef<HTMLDivElement>(null)
  const [songSettingsOpen, setSongSettingsOpen] = useState(false)
  const songSettingsWrapRef = useRef<HTMLDivElement>(null)
  const songSettingsButtonRef = useRef<HTMLButtonElement>(null)
  const songSettingsPopoverRef = useRef<HTMLDivElement>(null)
  const [vizOpen, setVizOpen] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  const [starred, setStarred] = useState(false)
  const [starBusy, setStarBusy] = useState(false)
  const autoDjItem = usePresence(settings.autoDjEnabled)
  const visualizerItem = usePresence(settings.visualizerEnabled)
  const sleepItem = usePresence(settings.sleepTimerEnabled)
  const shuffleItem = usePresence(settings.enableShuffleToggle)
  const repeatItem = usePresence(true)
  const lyricsItem = usePresence(settings.lyricsEnabled)

  const rangeRef = useRef<HTMLInputElement>(null)
  const skinRef = useRef<HTMLSpanElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  const draggingRef = useRef(false)

  const showProgress = useCallback(
    (value: number): void => {
      const audio = player.audioRef.current
      const max =
        Number.isFinite(audio?.duration) && audio!.duration > 0
          ? audio!.duration
          : player.duration > 0
            ? player.duration
            : 1
      const time = Math.min(Math.max(value || 0, 0), max)
      const percent = (time / max) * 100
      const range = rangeRef.current
      if (range) {
        range.value = String(time)
        range.style.setProperty('--progress', `${percent.toFixed(3)}%`)
        const text = `${formatTime(time)} of ${formatTime(max)}`
        if (range.getAttribute('aria-valuetext') !== text) range.setAttribute('aria-valuetext', text)
      }
      if (skinRef.current) skinRef.current.style.setProperty('--progress', `${percent.toFixed(3)}%`)
      if (timeRef.current) timeRef.current.textContent = formatTime(time)
    },
    [player.audioRef, player.duration]
  )

  const startDrag = useCallback((): void => {
    draggingRef.current = true
    const stop = (): void => {
      draggingRef.current = false
      window.removeEventListener('pointerup', stop, true)
      window.removeEventListener('pointercancel', stop, true)
    }
    window.addEventListener('pointerup', stop, true)
    window.addEventListener('pointercancel', stop, true)
  }, [])

  const moveSeek = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      const value = Number(event.target.value)
      if (draggingRef.current) showProgress(value)
      player.seek(value)
    },
    [player, showProgress]
  )

  useEffect(() => {
    let frame = 0
    const tick = (): void => {
      frame = window.requestAnimationFrame(tick)
      const audio = player.audioRef.current
      if (!audio || draggingRef.current) return
      showProgress(audio.currentTime || 0)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [player.audioRef, showProgress])

  useEffect(() => {
    setStarred(Boolean(currentSong?.starred))
  }, [currentSong?.id, currentSong?.starred])

  useEffect(() => {
    const id = currentSong?.id
    if (!id) return
    return onStarChanged((changedId, value) => {
      if (changedId === id) setStarred(value)
    })
  }, [currentSong?.id])

  useEffect(() => {
    setCardOpen(false)
  }, [currentSong?.id])

  async function toggleStar(): Promise<void> {
    if (!currentSong || currentSong.streamUrl || starBusy) return
    const next = !starred
    setStarBusy(true)
    try {
      await window.tosho.setStar({ id: currentSong.id, kind: 'song', starred: next })
      setStarred(next)
      emitStarChanged(currentSong.id, next)
    } catch {
    } finally {
      setStarBusy(false)
    }
  }

  useEffect(() => {
    if (!settings.sleepTimerEnabled) setSleepOpen(false)
  }, [settings.sleepTimerEnabled])

  useEffect(() => {
    if (!settings.visualizerEnabled) setVizOpen(false)
  }, [settings.visualizerEnabled])

  useEffect(() => {
    if (!sleepOpen) return
    const onPointerDown = (event: PointerEvent): void => {
      const node = sleepWrapRef.current
      if (node && event.target instanceof Node && node.contains(event.target)) return
      setSleepOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSleepOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [sleepOpen])

  useEffect(() => {
    if (!songSettingsOpen) return
    const first = songSettingsPopoverRef.current?.querySelector<HTMLElement>('input, button')
    first?.focus({ preventScroll: true })
    const onPointerDown = (event: PointerEvent): void => {
      const node = songSettingsWrapRef.current
      if (node && event.target instanceof Node && node.contains(event.target)) return
      setSongSettingsOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSongSettingsOpen(false)
        songSettingsButtonRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [songSettingsOpen])

  useEffect(() => {
    const onOpenViz = (): void => {
      if (settings.visualizerEnabled) setVizOpen(true)
    }
    window.addEventListener('tosho:open-visualizer', onOpenViz)
    return () => window.removeEventListener('tosho:open-visualizer', onOpenViz)
  }, [settings.visualizerEnabled])

  const loading = isBuffering && hasSong
  const playLabel = loading ? 'Loading track' : isPlaying ? 'Pause' : 'Play'
  const playIcon = loading ? 'spinner' : isPlaying ? 'pause' : 'play'

  function chooseSleep(option: SleepOption): void {
    player.setSleepTimer(option)
    setSleepOpen(false)
  }

  const sleepActive = sleepRemaining !== null || sleepAtTrackEnd

  const repeatLabel =
    repeatMode === 'one'
      ? 'Song loop is on. Click for no loop.'
      : repeatMode === 'all'
        ? 'Playlist loop is on. Click for song loop.'
        : 'Loop is off. Click for playlist loop.'

  const miniStyle = settings.visualizerStyle === 'butterchurn' ? 'bars' : settings.visualizerStyle
  const showGemChip = player.gemNotice && currentSong?.id === player.gemNotice.songId

  const progressSkin = (
    <span className="progress-skin" ref={skinRef} aria-hidden="true" style={{ '--progress': '0%' } as CSSProperties}>
      {settings.progressStyle === 'candle' && (
        <>
          <span className="candle-wax" />
          <span className="candle-burnt" />
          <span className="candle-flame" />
          <span className="candle-glow" />
        </>
      )}
      {settings.progressStyle === 'brew' && (
        <>
          <span className="brew-fill" />
          <span className="brew-bubbles" />
          <span className="brew-spark" />
        </>
      )}
      {settings.progressStyle === 'moon' && (
        <>
          <span className="moon-track" />
          <span className="moon-orb" />
          <span className="moon-stars" />
        </>
      )}
      {settings.progressStyle === 'wand' && (
        <>
          <span className="wand-trail" />
          <span className="wand-stick" />
          <span className="wand-spark" />
          <span className="wand-star">✦</span>
        </>
      )}
      {settings.progressStyle === 'ember' && (
        <>
          <span className="ember-bed" />
          <span className="ember-fill" />
          <span className="ember-sparks" />
          <span className="ember-glow" />
        </>
      )}
      {settings.progressStyle === 'spider' && (
        <>
          <span className="spider-thread" />
          <span className="spider-web spider-web-l" />
          <span className="spider-web spider-web-r" />
          <span className="spider-body" />
        </>
      )}
      {settings.progressStyle === 'crystal' && (
        <>
          <span className="crystal-trail" />
          <span className="crystal-gem" />
          <span className="crystal-glow" />
          <span className="crystal-stars" />
        </>
      )}
    </span>
  )

  const repeatPhoneLabel =
    repeatMode === 'one' ? 'Repeat: one' : repeatMode === 'all' ? 'Repeat: all' : 'Repeat: off'

  if (phone) {
    return (
      <footer className={`player-bar is-phone${loading ? ' is-loading' : ''}`} aria-label="Player">
        <div className="phone-bar-top">
          <button
            type="button"
            className="phone-bar-song"
            onClick={() => onOpenNowPlaying?.()}
            disabled={!hasSong}
            aria-label={
              hasSong
                ? `Open now playing: ${currentSong?.title} by ${currentSong?.artist}`
                : 'Nothing playing'
            }
            title="Open now playing"
          >
            <Cover id={currentSong?.coverArt ?? null} className="phone-bar-cover" size={200} />
            <span className="phone-bar-text">
              <strong className="phone-bar-title">{currentSong ? currentSong.title : 'Nothing playing'}</strong>
              <span className={`phone-bar-artist${error ? ' is-error' : ''}`}>
                {error ??
                  (loading
                    ? 'Loading track…'
                    : currentSong
                      ? currentSong.artist
                      : 'Pick a song to start listening')}
              </span>
            </span>
          </button>
          {sleepItem.rendered && <SleepTimerButton player={player} disabled={!hasSong} />}
        </div>

        <div className={`phone-bar-progress progress-range-wrap progress-style-${settings.progressStyle}`}>
          {progressSkin}
          <input
            ref={rangeRef}
            className="range"
            type="range"
            min={0}
            max={duration > 0 ? duration : 1}
            step={0.05}
            defaultValue={0}
            onPointerDown={startDrag}
            onPointerUp={() => {
              draggingRef.current = false
            }}
            onPointerCancel={() => {
              draggingRef.current = false
            }}
            onBlur={() => {
              draggingRef.current = false
            }}
            onChange={moveSeek}
            disabled={!hasSong || duration <= 0 || Boolean(currentSong?.streamUrl && !currentSong?.episodeId)}
            style={{ '--progress': '0%' } as CSSProperties}
            aria-label="Seek"
          />
        </div>

        <div className="phone-bar-controls">
          <button
            type="button"
            className={`phone-ctrl shuffle-btn${shuffleActive ? ' is-on' : ''}`}
            onClick={player.toggleShuffle}
            disabled={!hasSong}
            aria-label="Shuffle"
            aria-pressed={shuffleActive}
            title="Shuffle"
          >
            <Icon name="shuffle" size={22} />
          </button>
          <button
            type="button"
            className="phone-ctrl"
            onClick={player.previous}
            disabled={!hasSong}
            aria-label="Previous track"
            title="Previous track"
          >
            <Icon name="previous" size={26} />
          </button>
          <button
            type="button"
            className="play-btn phone-ctrl"
            onClick={player.toggle}
            disabled={!hasSong}
            aria-label={playLabel}
            title={playLabel}
          >
            <Icon name={playIcon} size={24} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
          </button>
          <button
            type="button"
            className="phone-ctrl"
            onClick={player.next}
            disabled={!hasSong}
            aria-label="Next track"
            title="Next track"
          >
            <Icon name="next" size={26} />
          </button>
          <button
            type="button"
            className={`phone-ctrl repeat-btn${repeatMode !== 'off' ? ' is-on' : ''}`}
            onClick={player.cycleRepeat}
            disabled={!hasSong}
            aria-label={repeatPhoneLabel}
            aria-pressed={repeatMode !== 'off'}
            title={repeatPhoneLabel}
          >
            <Icon name="loop" size={22} />
            {repeatMode === 'one' && (
              <span className="repeat-badge" aria-hidden="true">
                1
              </span>
            )}
          </button>
        </div>
      </footer>
    )
  }

  return (
    <>
      <footer
        className={`player-bar${loading ? ' is-loading' : ''}`}
        aria-label="Player"
      >
        <div className="player-track">
          <button
            type="button"
            className={`icon-btn playbar-heart phone-hide${starred ? ' is-on' : ''}`}
            onClick={() => void toggleStar()}
            disabled={!currentSong || Boolean(currentSong.streamUrl) || starBusy}
            aria-label={starred ? 'Remove this song from favorites' : 'Add this song to favorites'}
            aria-pressed={starred}
            title={starred ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Icon name="heart" size={19} />
          </button>
          <span className="player-cover-wrap">
            <Cover id={currentSong?.coverArt ?? null} className="player-cover" size={200} />
          </span>
          <div
            className="player-info"
            onContextMenu={(event) => {
              if (!currentSong) return
              event.preventDefault()
              openSongMenu(event, currentSong)
            }}
          >
            <div className="player-title">
              {currentSong ? (
                <button
                  type="button"
                  className="player-link"
                  onClick={() => setCardOpen(true)}
                  title={`Open the song card for ${currentSong.title}`}
                >
                  {currentSong.title}
                </button>
              ) : (
                'Nothing playing'
              )}
            </div>
            <div className={`player-artist${error ? ' is-error' : ''}`}>
              {error ??
                (loading
                  ? 'Loading track…'
                  : currentSong ? (
                    currentSong.artistId ? (
                      <button
                        type="button"
                        className="player-link"
                        onClick={() => onOpenArtist(currentSong.artistId as string)}
                        title={`Go to artist: ${currentSong.artist}`}
                      >
                        {currentSong.artist}
                      </button>
                    ) : (
                      currentSong.artist
                    )
                  ) : (
                    'Choose an album to start listening'
                  ))}
            </div>
            {showGemChip && (
              <span className="gem-chip phone-hide" title={player.gemNotice?.reason}>
                ✦ Hidden gem
              </span>
            )}
          </div>
          {autoDjItem.rendered && (
            <span className={`playbar-item phone-hide${vanishClass(autoDjItem.leaving)}`}>
              <button
                type="button"
                className={`chip chip-button${autoDjActive ? ' is-on' : ''}`}
                onClick={player.toggleAutoDj}
                aria-pressed={autoDjActive}
                disabled={autoDjItem.leaving}
                title={
                  autoDjActive
                    ? 'Auto DJ is on. It adds tracks when the queue ends. Click to turn it off.'
                    : 'Auto DJ is off for this session. Click to turn it on.'
                }
              >
                Auto DJ
              </button>
            </span>
          )}
        </div>

        <div className="player-center">
          <div className="player-controls">
            {shuffleItem.rendered && (
              <span className={`playbar-item${vanishClass(shuffleItem.leaving)}`}>
                <button
                  type="button"
                  className={`icon-btn shuffle-btn${shuffleActive ? ' is-on' : ''}`}
                  onClick={player.toggleShuffle}
                  disabled={!hasSong || player.queue.length < 2 || shuffleItem.leaving}
                  aria-label="Shuffle the playlist while listening"
                  aria-pressed={shuffleActive}
                  title="Shuffle the playlist while listening"
                >
                  <Icon name="shuffle" size={18} />
                </button>
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={player.previous}
              disabled={!hasSong}
              aria-label="Previous track"
              title="Previous track"
            >
              <Icon name="previous" size={21} />
            </button>
            <button
              type="button"
              className="play-btn"
              onClick={player.toggle}
              disabled={!hasSong}
              aria-label={playLabel}
              title={playLabel}
            >
              <Icon name={playIcon} size={20} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={player.next}
              disabled={!hasSong}
              aria-label="Next track"
              title="Next track"
            >
              <Icon name="next" size={21} />
            </button>
            {repeatItem.rendered && (
              <span className={`playbar-item${vanishClass(repeatItem.leaving)}`}>
                <button
                  type="button"
                  className={`icon-btn repeat-btn${repeatMode !== 'off' ? ' is-on' : ''}`}
                  onClick={player.cycleRepeat}
                  disabled={!hasSong || repeatItem.leaving}
                  aria-label={repeatLabel}
                  aria-pressed={repeatMode !== 'off'}
                  title={repeatLabel}
                >
                  <Icon name="loop" size={18} />
                  {repeatMode === 'one' && (
                    <span className="repeat-badge" aria-hidden="true">
                      1
                    </span>
                  )}
                </button>
              </span>
            )}
          </div>

          <div className="progress-row">
            <span className="time time-current" ref={timeRef}>
              {formatTime(currentTime)}
            </span>
            <span className={`progress-range-wrap progress-style-${settings.progressStyle}`}>
              {progressSkin}
              <input
                ref={rangeRef}
                className="range"
                type="range"
                min={0}
                max={duration > 0 ? duration : 1}
                step={0.05}
                defaultValue={0}
                onPointerDown={startDrag}
                onPointerUp={() => {
                  draggingRef.current = false
                }}
                onPointerCancel={() => {
                  draggingRef.current = false
                }}
                onBlur={() => {
                  draggingRef.current = false
                }}
                onChange={moveSeek}
                disabled={!hasSong || duration <= 0 || Boolean(currentSong?.streamUrl)}
                style={{ '--progress': '0%' } as CSSProperties}
                aria-label="Seek"
              />
            </span>
            <span className="time">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="player-right">
          {visualizerItem.rendered && (
            <span className={`playbar-item phone-hide${vanishClass(visualizerItem.leaving)}`}>
              <button
                type="button"
                className="viz-mini"
                onClick={() => setVizOpen(true)}
                disabled={visualizerItem.leaving}
                aria-label="Open full screen visualizer"
                title="Open full screen visualizer"
              >
                <Visualizer analyser={player.analyser} style={miniStyle} className="player-visualizer" />
              </button>
            </span>
          )}

          {sleepItem.rendered && (
            <span className={`playbar-item phone-hide${vanishClass(sleepItem.leaving)}`}>
              <div className="popover-wrap" ref={sleepWrapRef}>
                <button
                  type="button"
                  className={`icon-btn${sleepActive ? ' is-on' : ''}`}
                  onClick={() => setSleepOpen((open) => !open)}
                  aria-label="Sleep timer"
                  aria-expanded={sleepOpen}
                  title="Sleep timer"
                >
                  <Icon name="sleep" size={19} />
                </button>
                {sleepActive && sleepRemaining !== null && (
                  <span className="sleep-badge">{formatCountdown(sleepRemaining)}</span>
                )}
                {sleepOpen && (
                  <div className="popover sleep-popover" role="menu">
                    <p className="popover-title">Sleep timer</p>
                    <p className="popover-note">
                      {sleepAtTrackEnd ? 'Stops at the end of this track.' : 'Pauses playback when time is up.'}
                    </p>
                    {[15, 30, 45, 60].map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        role="menuitem"
                        className="popover-item"
                        onClick={() => chooseSleep(minutes)}
                      >
                        In {minutes} minutes
                      </button>
                    ))}
                    <button type="button" role="menuitem" className="popover-item" onClick={() => chooseSleep('end')}>
                      At end of track
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="popover-item is-muted"
                      onClick={() => chooseSleep(null)}
                      disabled={!sleepActive}
                    >
                      Turn off
                    </button>
                  </div>
                )}
              </div>
            </span>
          )}

          {lyricsItem.rendered && (
            <span className={`playbar-item${vanishClass(lyricsItem.leaving)}`}>
              <button
                type="button"
                className={`icon-btn${lyricsOpen ? ' is-on' : ''}`}
                onClick={onOpenLyrics}
                disabled={!hasSong || lyricsItem.leaving}
                aria-label={lyricsOpen ? 'Hide lyrics' : 'Show lyrics'}
                aria-pressed={lyricsOpen}
                title="Lyrics"
              >
                <Icon name="lyrics" size={19} />
              </button>
            </span>
          )}

          <button
            type="button"
            className={`icon-btn${queueOpen ? ' is-on' : ''}`}
            onClick={onOpenQueue}
            aria-label={queueOpen ? 'Hide queue' : 'Open queue'}
            aria-pressed={queueOpen}
            title="Queue"
          >
            <Icon name="queue" size={19} />
          </button>

          <button
            type="button"
            className={`icon-btn${castActive ? ' is-on' : ''}`}
            onClick={onOpenCast}
            aria-label={castActive ? 'Casting is on. Manage connected devices' : 'Connect to a device'}
            aria-pressed={castActive}
            title="Connect to a device"
          >
            <Icon name="cast" size={19} />
          </button>

          <button
            type="button"
            className="icon-btn phone-hide"
            onClick={onOpenMiniplayer}
            aria-label="Open miniplayer"
            title="Open miniplayer"
          >
            <Icon name="mini" size={19} />
          </button>

          <Icon name="volume" size={20} className="volume-icon phone-hide" />
          <input
            className="range volume-range phone-hide"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(event) => player.setVolume(Number(event.target.value))}
            style={{ '--progress': `${Math.round(volume * 100)}%` } as CSSProperties}
            aria-label="Volume"
          />

          <div className="popover-wrap song-settings-wrap phone-hide" ref={songSettingsWrapRef}>
            <button
              ref={songSettingsButtonRef}
              type="button"
              id="song-settings-button"
              className={`icon-btn${songSettingsOpen ? ' is-on' : ''}`}
              onClick={() => {
                const next = !songSettingsOpen
                setSongSettingsOpen(next)
                if (!next) songSettingsButtonRef.current?.focus({ preventScroll: true })
              }}
              aria-label="Song settings"
              aria-expanded={songSettingsOpen}
              aria-controls="song-settings-popover"
              title="Song settings"
            >
              <Icon name="sliders" size={19} />
            </button>
            {songSettingsOpen && (
              <div
                ref={songSettingsPopoverRef}
                id="song-settings-popover"
                className="popover song-settings-popover"
                role="dialog"
                aria-label="Song settings"
              >
                <p className="popover-title">Song settings</p>
                <label className="song-setting">
                  <span className="song-setting-row">
                    <span>Crossfade</span>
                    <span className="song-setting-value">
                      {settings.crossfadeSeconds === 0 ? 'Off' : `${settings.crossfadeSeconds} s`}
                    </span>
                  </span>
                  <input
                    className="range song-setting-range"
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={settings.crossfadeSeconds}
                    onChange={(event) => void onSettingsChange({ crossfadeSeconds: Number(event.target.value) })}
                    style={{ '--progress': `${(settings.crossfadeSeconds / 12) * 100}%` } as CSSProperties}
                    aria-label="Crossfade length in seconds"
                  />
                </label>
                <label className="song-setting">
                  <span className="song-setting-row">
                    <span>Playback speed</span>
                    <span className="song-setting-value">{settings.playbackSpeed.toFixed(2)}×</span>
                  </span>
                  <input
                    className="range song-setting-range"
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={settings.playbackSpeed}
                    onChange={(event) => void onSettingsChange({ playbackSpeed: Number(event.target.value) })}
                    style={{ '--progress': `${((settings.playbackSpeed - 0.5) / 1.5) * 100}%` } as CSSProperties}
                    aria-label="Playback speed"
                  />
                </label>
                <label className="song-setting">
                  <span className="song-setting-row">
                    <span>Pitch</span>
                    <span className="song-setting-value">
                      {settings.pitchSemitones > 0 ? '+' : ''}
                      {settings.pitchSemitones} st
                    </span>
                  </span>
                  <input
                    className="range song-setting-range"
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={settings.pitchSemitones}
                    onChange={(event) => void onSettingsChange({ pitchSemitones: Number(event.target.value) })}
                    style={{ '--progress': `${((settings.pitchSemitones + 12) / 24) * 100}%` } as CSSProperties}
                    aria-label="Pitch in semitones"
                  />
                </label>
                <p className="popover-note">
                  Crossfade fades the end of a song out and the next song in. A pitch change also changes the
                  speed, like a record player.
                </p>
                <button
                  type="button"
                  className="popover-item is-muted"
                  onClick={() =>
                    void onSettingsChange({ crossfadeSeconds: 0, playbackSpeed: 1, pitchSemitones: 0 })
                  }
                  disabled={
                    settings.crossfadeSeconds === 0 &&
                    settings.playbackSpeed === 1 &&
                    settings.pitchSemitones === 0
                  }
                >
                  Reset song settings
                </button>
              </div>
            )}
          </div>
        </div>
        {settings.blackCatMode && (
          <BlackCat
            player={player}
            personality={settings.catPersonality}
            screenReader={settings.screenReader}
            pattern={settings.catPattern}
          />
        )}
      </footer>

      {cardOpen && currentSong && <SongCard song={currentSong} onClose={() => setCardOpen(false)} />}

      {vizOpen && settings.visualizerEnabled && (
        <VisualizerOverlay
          analyser={player.analyser}
          initialStyle={settings.visualizerStyle}
          title={currentSong?.title ?? 'Nothing playing'}
          artist={currentSong?.artist ?? 'tosho'}
          song={currentSong}
          currentTime={player.currentTime}
          duration={player.duration || currentSong?.duration || 0}
          lyricsEnabled={settings.lyricsEnabled}
          butterchurnPreset={settings.butterchurnPreset}
          onButterchurnPresetChange={(name) => void onSettingsChange({ butterchurnPreset: name })}
          onClose={() => setVizOpen(false)}
        >
          <div className="viz-overlay-controls">
            <button
              type="button"
              className="btn-primary viz-play"
              onClick={player.toggle}
              disabled={!hasSong}
              aria-label={playLabel}
            >
              <Icon name={playIcon} size={20} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
            </button>
            <button type="button" className="icon-btn" onClick={player.previous} disabled={!hasSong} aria-label="Previous track">
              <Icon name="previous" size={22} />
            </button>
            <button type="button" className="icon-btn" onClick={player.next} disabled={!hasSong} aria-label="Next track">
              <Icon name="next" size={22} />
            </button>
          </div>
        </VisualizerOverlay>
      )}
    </>
  )
}
