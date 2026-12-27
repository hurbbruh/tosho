import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ChangeEvent } from 'react'
import type { ArtistProfile, AppSettings, LyricResult } from '../../../shared/types'
import { formatBigNumber, formatTime, imageProxyUrl, initials } from '../format'
import { dominantCoverColor } from '../coverColor'
import { activeLineIndex, parseLyrics } from '../lyricsSync'
import { emitStarChanged, onStarChanged } from '../starEvents'
import type { PlayerState } from '../usePlayer'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { ToshoMascot } from './ToshoMascot'

const profileCache = new Map<string, ArtistProfile>()

const LYRIC_OFFSET_KEY = 'tosho:lyric-offset:'

function loadLyricOffset(songId: string | null): number {
  if (!songId) return 0
  try {
    const raw = window.localStorage.getItem(LYRIC_OFFSET_KEY + songId)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? Math.max(-30000, Math.min(30000, Math.round(value))) : 0
  } catch {
    return 0
  }
}

function saveLyricOffset(songId: string, value: number): void {
  try {
    if (value === 0) window.localStorage.removeItem(LYRIC_OFFSET_KEY + songId)
    else window.localStorage.setItem(LYRIC_OFFSET_KEY + songId, String(value))
  } catch {
  }
}

function formatLyricOffset(ms: number): string {
  if (ms === 0) return 'Lyrics in sync'
  const seconds = (Math.abs(ms) / 1000).toFixed(1).replace(/\.0$/, '')
  return ms > 0 ? `Lyrics ${seconds}s later` : `Lyrics ${seconds}s earlier`
}

interface NowPlayingCardProps {
  player: PlayerState
  settings: AppSettings
  onClose: () => void
  onOpenQueue: () => void
  onOpenArtist: (id: string) => void
  onOpenCast: () => void
}

export function NowPlayingCard({ player, settings, onClose, onOpenQueue, onOpenArtist, onOpenCast }: NowPlayingCardProps) {
  const song = player.currentSong
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const rangeRef = useRef<HTMLInputElement>(null)
  const draggingRef = useRef(false)
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([])
  const lyricsRef = useRef<HTMLElement>(null)
  const lyricViewRef = useRef<HTMLDivElement>(null)

  const songId = song?.id ?? null
  const artistId = song?.artistId ?? null
  const artistName = song?.artist ?? ''
  const isStream = Boolean(song?.streamUrl)

  const [starred, setStarred] = useState(Boolean(song?.starred))
  const [starBusy, setStarBusy] = useState(false)
  useEffect(() => {
    setStarred(Boolean(song?.starred))
  }, [songId, song?.starred])
  useEffect(() => {
    if (!songId) return
    return onStarChanged((changedId, value) => {
      if (changedId === songId) setStarred(value)
    })
  }, [songId])

  async function toggleStar(): Promise<void> {
    if (!song || isStream || starBusy) return
    const next = !starred
    setStarBusy(true)
    try {
      await window.tosho.setStar({ id: song.id, kind: 'song', starred: next })
      setStarred(next)
      emitStarChanged(song.id, next)
    } catch {
    } finally {
      setStarBusy(false)
    }
  }

  function startDrag(): void {
    draggingRef.current = true
    const stop = (): void => {
      draggingRef.current = false
      window.removeEventListener('pointerup', stop, true)
      window.removeEventListener('pointercancel', stop, true)
    }
    window.addEventListener('pointerup', stop, true)
    window.addEventListener('pointercancel', stop, true)
  }

  function moveSeek(event: ChangeEvent<HTMLInputElement>): void {
    const value = Number(event.target.value)
    if (draggingRef.current) {
      const audio = player.audioRef.current
      const max = Number.isFinite(audio?.duration) && audio!.duration > 0 ? audio!.duration : duration > 0 ? duration : 1
      const percent = (Math.min(Math.max(value, 0), max) / max) * 100
      event.target.style.setProperty('--progress', `${percent.toFixed(3)}%`)
      event.target.setAttribute('aria-valuetext', `${formatTime(value)} of ${formatTime(max)}`)
    }
    player.seek(value)
  }

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const node = dialogRef.current
      if (!node) return
      const items = Array.from(
        node.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), [href], select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((item) => item.offsetParent !== null)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  useEffect(() => {
    let frame = 0
    const tick = (): void => {
      frame = window.requestAnimationFrame(tick)
      const audio = player.audioRef.current
      const range = rangeRef.current
      if (!audio || !range || draggingRef.current) return
      const max =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : player.duration > 0 ? player.duration : 1
      const time = Math.min(Math.max(audio.currentTime || 0, 0), max)
      const percent = (time / max) * 100
      range.value = String(time)
      range.style.setProperty('--progress', `${percent.toFixed(3)}%`)
      const text = `${formatTime(time)} of ${formatTime(max)}`
      if (range.getAttribute('aria-valuetext') !== text) range.setAttribute('aria-valuetext', text)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [player.audioRef, player.duration])

  const [results, setResults] = useState<LyricResult[]>([])
  const [active, setActive] = useState(0)
  const [lyricsLoading, setLyricsLoading] = useState(true)
  const [lyricsError, setLyricsError] = useState<string | null>(null)
  const [lyricsInView, setLyricsInView] = useState(false)
  const [engaged, setEngaged] = useState(false)
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [lyricTint, setLyricTint] = useState<string | null>(null)
  const [showSync, setShowSync] = useState(false)
  const [offsetMs, setOffsetMs] = useState(() => loadLyricOffset(songId))
  const duration = player.duration || song?.duration || 0
  const lyricsOn = settings.lyricsEnabled !== false

  useEffect(() => {
    setLyricsOpen(false)
    setShowSync(false)
    setOffsetMs(loadLyricOffset(songId))
  }, [songId])

  useEffect(() => {
    let alive = true
    setLyricTint(null)
    const coverArt = song?.coverArt ?? null
    if (!coverArt) {
      return () => {
        alive = false
      }
    }
    void dominantCoverColor(coverArt).then((color) => {
      if (alive) setLyricTint(color)
    })
    return () => {
      alive = false
    }
  }, [songId, song?.coverArt])

  function changeOffset(deltaMs: number): void {
    if (!songId) return
    setOffsetMs((value) => {
      const next = Math.max(-30000, Math.min(30000, value + deltaMs))
      saveLyricOffset(songId, next)
      return next
    })
  }

  function resetOffset(): void {
    if (!songId) return
    setOffsetMs(0)
    saveLyricOffset(songId, 0)
  }

  useEffect(() => {
    if (!song || !lyricsOn) {
      setResults([])
      setActive(0)
      setLyricsLoading(false)
      setLyricsError(null)
      return
    }
    let cancelled = false
    setLyricsLoading(true)
    setLyricsError(null)
    setResults([])
    setActive(0)
    if (song.streamUrl) {
      setLyricsLoading(false)
      setLyricsError('Lyrics are not available for radio streams.')
      return
    }
    window.tosho
      .getLyrics(song.title, song.artist, song.album, song.duration || duration)
      .then((list) => {
        if (cancelled) return
        setResults(list)
        if (list.length === 0) setLyricsError('No lyrics found on the enabled lyrics sites.')
      })
      .catch((reason: unknown) => {
        if (!cancelled) setLyricsError(reason instanceof Error ? reason.message : 'Could not load lyrics.')
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [songId, song?.duration, song?.streamUrl, lyricsOn, duration])

  const current = results[active]
  const parsed = useMemo(() => parseLyrics(current?.text ?? '', duration), [current?.text, duration])
  const activeIndex = parsed.timed ? activeLineIndex(parsed.lines, player.currentTime - offsetMs / 1000) : -1

  useEffect(() => {
    const element = lyricsRef.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        setLyricsInView(Boolean(entry && entry.isIntersecting))
      },
      { threshold: 0.2 }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [lyricsOn, songId])

  useEffect(() => {
    if (!engaged || !lyricsInView || !parsed.timed || activeIndex < 0) return
    const line = lineRefs.current[activeIndex]
    if (!line) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || settings.reduceMotion
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth'
    if (!lyricsOpen) {
      const view = lyricViewRef.current
      if (!view) return
      view.scrollTo({ top: Math.max(0, line.offsetTop - 2), behavior })
      return
    }
    line.scrollIntoView({ block: 'center', behavior })
  }, [activeIndex, parsed.timed, lyricsInView, engaged, settings.reduceMotion, lyricsOpen])

  const swipeRef = useRef<{ startY: number; startX: number; active: boolean } | null>(null)
  const [swipeY, setSwipeY] = useState(0)
  const [swiping, setSwiping] = useState(false)

  function onCardTouchStart(event: React.TouchEvent<HTMLElement>): void {
    const touch = event.touches[0]
    if (!touch) return
    const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0
    swipeRef.current = { startY: touch.clientY, startX: touch.clientX, active: atTop }
  }

  function onCardTouchMove(event: React.TouchEvent<HTMLElement>): void {
    const swipe = swipeRef.current
    const touch = event.touches[0]
    if (!swipe || !touch || !swipe.active) return
    const dy = touch.clientY - swipe.startY
    const dx = Math.abs(touch.clientX - swipe.startX)
    if (dy <= 0 || dx > dy) {
      if (swipeY !== 0) {
        setSwipeY(0)
        setSwiping(false)
      }
      return
    }
    setSwiping(true)
    setSwipeY(Math.min(360, dy * 0.9))
  }

  function onCardTouchEnd(): void {
    const swipe = swipeRef.current
    swipeRef.current = null
    if (!swipe) return
    const shouldClose = swiping && swipeY >= 96
    setSwiping(false)
    setSwipeY(0)
    if (shouldClose) onClose()
  }

  const [profile, setProfile] = useState<ArtistProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [bioExpanded, setBioExpanded] = useState(false)

  useEffect(() => {
    setImageFailed(false)
    setBioExpanded(false)
    if (!artistId) {
      setProfile(null)
      setProfileLoading(false)
      return
    }
    const cached = profileCache.get(artistId)
    if (cached) {
      setProfile(cached)
      setProfileLoading(false)
      return
    }
    let cancelled = false
    setProfile(null)
    setProfileLoading(true)
    window.tosho
      .getArtistProfile(artistId, artistName)
      .then((result) => {
        profileCache.set(artistId, result)
        if (!cancelled) setProfile(result)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [artistId, artistName])

  if (!song) return null

  const loading = player.isBuffering
  const playLabel = loading ? 'Loading track' : player.isPlaying ? 'Pause' : 'Play'
  const playIcon = loading ? 'spinner' : player.isPlaying ? 'pause' : 'play'
  const repeatLabel = player.repeatMode === 'one' ? 'Repeat: one' : player.repeatMode === 'all' ? 'Repeat: all' : 'Repeat: off'
  const elapsed = Math.min(Math.max(player.currentTime || 0, 0), duration > 0 ? duration : player.currentTime || 0)
  const remaining = Math.max(0, duration - elapsed)
  const canSeek = duration > 0 && (!isStream || Boolean(song.episodeId))
  const coverSize = duration > 0 ? duration : 1
  const bioLong = Boolean(profile && profile.bio && profile.bio.length > 170)
  const hasLyrics = !lyricsLoading && !lyricsError && Boolean(current?.text)

  function onLyricsClick(event: React.MouseEvent<HTMLElement>): void {
    const target = event.target as HTMLElement | null
    if (!target) return
    if (target.closest('button, .np-lyric-tabs, .np-sync')) return
    if (!hasLyrics || lyricsOpen) return
    setLyricsOpen(true)
  }

  return (
    <section
      ref={dialogRef}
      className={`np-card${swiping ? ' is-swiping' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing: ${song.title} by ${song.artist}`}
      style={swipeY > 0 ? { transform: `translateY(${swipeY}px)` } : undefined}
      onTouchStart={onCardTouchStart}
      onTouchMove={onCardTouchMove}
      onTouchEnd={onCardTouchEnd}
      onTouchCancel={onCardTouchEnd}
    >
      <header className="np-head">
        <button
          ref={closeRef}
          type="button"
          className="icon-btn np-icon"
          onClick={onClose}
          aria-label="Close now playing"
          title="Close"
        >
          <Icon name="down" size={24} />
        </button>
        <span className="np-head-label">
          <ToshoMascot size={30} mood={player.isPlaying ? 'playing' : 'idle'} pattern={settings.catPattern} />
          <span>{song.album || 'Now playing'}</span>
        </span>
        <div className="np-head-right">
          <button
            type="button"
            className="icon-btn np-icon"
            onClick={onOpenCast}
            aria-label="Cast to a device"
            title="Cast"
          >
            <Icon name="cast" size={20} />
          </button>
          <button
            type="button"
            className="icon-btn np-icon"
            onClick={onOpenQueue}
            aria-label="Open queue"
            title="Queue"
          >
            <Icon name="queue" size={21} />
          </button>
        </div>
      </header>

      <div className="np-scroll" ref={scrollRef} onScroll={() => setEngaged(true)}>
        <div className="np-cover-wrap">
          <Cover id={song.coverArt} className="np-cover" size={600} />
        </div>

        <div className="np-title-row">
          <div className="np-heading">
            <h2 className="np-title">{song.title}</h2>
            {artistId ? (
              <button
                type="button"
                className="np-artist np-artist-link"
                onClick={() => onOpenArtist(artistId)}
                aria-label={`Go to artist: ${song.artist}`}
              >
                {song.artist}
              </button>
            ) : (
              <p className="np-artist">{song.artist}</p>
            )}
          </div>
          <button
            type="button"
            className={`icon-btn np-heart${starred ? ' is-on' : ''}`}
            onClick={() => void toggleStar()}
            disabled={isStream || starBusy}
            aria-label={starred ? 'Remove this song from favorites' : 'Add this song to favorites'}
            aria-pressed={starred}
            title={starred ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Icon name="heart" size={22} />
          </button>
        </div>

        <div className="np-seek">
          <input
            ref={rangeRef}
            className="range np-range"
            type="range"
            min={0}
            max={coverSize}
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
            disabled={!canSeek}
            style={{ '--progress': '0%' } as CSSProperties}
            aria-label="Seek"
          />
          <div className="np-times" aria-hidden="true">
            <span>{formatTime(elapsed)}</span>
            <span>-{formatTime(remaining)}</span>
          </div>
        </div>

        {lyricsOn && (
          <section
            className={`np-lyrics${lyricsOpen ? ' is-open' : ''}${hasLyrics && !lyricsOpen ? ' is-tappable' : ''}`}
            aria-label="Lyrics"
            ref={lyricsRef}
            style={lyricTint ? ({ '--np-tint': lyricTint } as CSSProperties) : undefined}
            onClick={onLyricsClick}
          >
            <div className="np-block-head">
              <button
                type="button"
                className="np-lyrics-toggle"
                onClick={(event) => {
                  event.stopPropagation()
                  if (hasLyrics) setLyricsOpen((value) => !value)
                }}
                aria-expanded={lyricsOpen}
                aria-label={lyricsOpen ? 'Collapse lyrics' : 'Expand lyrics'}
                disabled={!hasLyrics}
              >
                <span className="np-eyebrow">Lyrics</span>
                {hasLyrics && <Icon name={lyricsOpen ? 'up' : 'down'} size={14} />}
              </button>
              {hasLyrics && (
                <div className="np-lyric-actions">
                  {parsed.timed && (
                    <button
                      type="button"
                      className={`np-lyric-btn${showSync ? ' is-on' : ''}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        setShowSync((value) => !value)
                      }}
                      aria-label="Lyric sync options"
                      aria-expanded={showSync}
                    >
                      <Icon name="settings" size={13} />
                      <span>Sync</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            {!lyricsLoading && !lyricsError && results.length > 1 && (
              <div className="np-lyric-tabs" role="tablist" aria-label="Lyric sources">
                {results.map((result, position) => (
                  <button
                    key={result.source}
                    type="button"
                    role="tab"
                    aria-selected={position === active}
                    className={`np-lyric-tab${position === active ? ' is-active' : ''}`}
                    onClick={() => setActive(position)}
                  >
                    {result.source}
                    {result.synced ? ' · synced' : ''}
                  </button>
                ))}
              </div>
            )}
            {lyricsLoading ? (
              <p className="np-note" role="status">
                <Icon name="spinner" size={16} className="icon-spin" />
                <span>Looking for lyrics…</span>
              </p>
            ) : lyricsError ? (
              <p className="np-note">
                <Icon name="lyrics" size={16} />
                <span>{lyricsError}</span>
              </p>
            ) : (
              <>
                {parsed.timed && showSync && (
                  <div className="np-sync" role="group" aria-label="Lyric sync">
                    <p className="np-sync-value">{formatLyricOffset(offsetMs)}</p>
                    <div className="np-sync-buttons">
                      <button type="button" onClick={() => changeOffset(-500)}>
                        −0.5s
                      </button>
                      <button type="button" onClick={() => changeOffset(500)}>
                        +0.5s
                      </button>
                      <button type="button" onClick={() => changeOffset(-100)}>
                        −0.1s
                      </button>
                      <button type="button" onClick={() => changeOffset(100)}>
                        +0.1s
                      </button>
                      <button type="button" onClick={resetOffset} disabled={offsetMs === 0}>
                        Reset
                      </button>
                    </div>
                  </div>
                )}
                <div className={`np-lyric-view${lyricsOpen ? ' is-open' : ''}`} ref={lyricViewRef}>
                  {parsed.timed ? (
                    <div className="np-lyric-lines">
                      {parsed.lines.map((line, index) => (
                        <button
                          key={`${index}-${line.time}`}
                          type="button"
                          ref={(element) => {
                            lineRefs.current[index] = element
                          }}
                          className={`np-lyric-line${index === activeIndex ? ' is-active' : ''}${
                            activeIndex >= 0 && index < activeIndex ? ' is-past' : ''
                          }`}
                          onClick={(event) => {
                            if (!lyricsOpen) return
                            event.stopPropagation()
                            player.seek(Math.max(0, line.time + offsetMs / 1000 + 0.05))
                          }}
                        >
                          {line.text}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <pre className="np-lyric-plain">{current?.text}</pre>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {artistId && (
          <section className="np-about" aria-label="About the artist">
            <div className="np-about-media">
              {profile?.imageUrl && !imageFailed ? (
                <img
                  className="np-about-img"
                  src={imageProxyUrl(profile.imageUrl)}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div className="np-about-fallback" aria-hidden="true">
                  <span>{initials(profile?.name || song.artist)}</span>
                </div>
              )}
              <span className="np-about-pill">About the artist</span>
            </div>
            <div className="np-about-body">
              <div className="np-about-row">
                <h3 className="np-about-name">{profile?.name || song.artist}</h3>
                <button
                  type="button"
                  className="np-open-artist"
                  onClick={() => onOpenArtist(artistId)}
                >
                  Open artist
                </button>
              </div>
              {profile && profile.followers !== null && (
                <p className="np-about-meta">{formatBigNumber(profile.followers)} followers</p>
              )}
              {profileLoading ? (
                <p className="np-note" role="status">
                  <Icon name="spinner" size={16} className="icon-spin" />
                  <span>Looking up the artist…</span>
                </p>
              ) : profile?.bio ? (
                <>
                  <p className={`np-about-bio${bioLong && !bioExpanded ? ' is-clamped' : ''}`}>{profile.bio}</p>
                  {bioLong && (
                    <button type="button" className="np-link" onClick={() => setBioExpanded((value) => !value)}>
                      {bioExpanded ? 'Show less' : 'Read more'}
                    </button>
                  )}
                </>
              ) : (
                <p className="np-about-bio">No biography was found for this artist yet.</p>
              )}
              {profile?.source && (
                <p className="np-about-source">
                  {profile.sourceUrl ? (
                    <button
                      type="button"
                      className="np-link"
                      onClick={() => {
                        const url = profile.sourceUrl
                        if (url) void window.tosho.openExternal(url).catch(() => undefined)
                      }}
                    >
                      Read on {profile.source}
                    </button>
                  ) : (
                    `Source: ${profile.source}`
                  )}
                </p>
              )}
            </div>
          </section>
        )}
      </div>

      <footer className="np-foot">
        <button
          type="button"
          className={`np-ctrl shuffle-btn${player.shuffleActive ? ' is-on' : ''}`}
          onClick={player.toggleShuffle}
          aria-label="Shuffle"
          aria-pressed={player.shuffleActive}
        >
          <Icon name="shuffle" size={24} />
        </button>
        <button type="button" onClick={player.previous} aria-label="Previous track" title="Previous track">
          <Icon name="previous" size={28} />
        </button>
        <button
          type="button"
          className="play-btn np-play"
          onClick={player.toggle}
          aria-label={playLabel}
          title={playLabel}
        >
          <Icon name={playIcon} size={26} className={playIcon === 'spinner' ? 'icon-spin' : undefined} />
        </button>
        <button type="button" onClick={player.next} aria-label="Next track" title="Next track">
          <Icon name="next" size={28} />
        </button>
        <button
          type="button"
          className={`np-ctrl repeat-btn${player.repeatMode !== 'off' ? ' is-on' : ''}`}
          onClick={player.cycleRepeat}
          aria-label={repeatLabel}
          aria-pressed={player.repeatMode !== 'off'}
          title={repeatLabel}
        >
          <Icon name="loop" size={24} />
          {player.repeatMode === 'one' && (
            <span className="repeat-badge" aria-hidden="true">
              1
            </span>
          )}
        </button>
      </footer>
    </section>
  )
}
