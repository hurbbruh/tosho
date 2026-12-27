import { useEffect, useMemo, useRef, useState } from 'react'
import type { LyricResult, Song } from '../../../shared/types'
import { activeLineIndex, parseLyrics } from '../lyricsSync'
import { Icon } from './Icon'

interface LyricsPanelProps {
  song: Song
  currentTime: number
  duration: number
  onSeek?: (time: number) => void
  onClose: () => void
}

const OFFSET_KEY = 'tosho:lyric-offset:'

function loadOffset(songId: string): number {
  try {
    const raw = window.localStorage.getItem(OFFSET_KEY + songId)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? Math.max(-30000, Math.min(30000, Math.round(value))) : 0
  } catch {
    return 0
  }
}

function saveOffset(songId: string, value: number): void {
  try {
    if (value === 0) window.localStorage.removeItem(OFFSET_KEY + songId)
    else window.localStorage.setItem(OFFSET_KEY + songId, String(value))
  } catch {
  }
}

function formatOffset(ms: number): string {
  if (ms === 0) return 'No offset'
  const seconds = (ms / 1000).toFixed(1).replace(/\.0$/, '')
  return ms > 0 ? `Lyrics ${seconds}s later` : `Lyrics ${Math.abs(Number(seconds))}s earlier`
}

export function LyricsPanel({ song, currentTime, duration, onSeek, onClose }: LyricsPanelProps) {
  const [results, setResults] = useState<LyricResult[]>([])
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offsetMs, setOffsetMs] = useState(() => loadOffset(song.id))
  const [showSync, setShowSync] = useState(false)
  const linesRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    setOffsetMs(loadOffset(song.id))
  }, [song.id])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setResults([])
    setActive(0)

    if (song.streamUrl) {
      setLoading(false)
      setError('Lyrics are not available for radio streams.')
      return
    }

    window.tosho
      .getLyrics(song.title, song.artist, song.album, song.duration || duration)
      .then((list) => {
        if (cancelled) return
        setResults(list)
        if (list.length === 0) {
          setError('No lyrics found on the enabled lyrics sites.')
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load lyrics.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [song.id, song.album, song.artist, song.title, song.duration, song.streamUrl, duration])

  const current = results[active]
  const parsed = useMemo(() => parseLyrics(current?.text ?? '', duration), [current?.text, duration])
  const syncTime = currentTime - offsetMs / 1000
  const activeIndex = parsed.timed ? activeLineIndex(parsed.lines, syncTime) : -1

  function changeOffset(deltaMs: number): void {
    setOffsetMs((value) => {
      const next = Math.max(-30000, Math.min(30000, value + deltaMs))
      saveOffset(song.id, next)
      return next
    })
  }

  function resetOffset(): void {
    setOffsetMs(0)
    saveOffset(song.id, 0)
  }

  useEffect(() => {
    if (!parsed.timed || activeIndex < 0) return
    const container = linesRef.current
    const line = lineRefs.current[activeIndex]
    if (!container || !line) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const top = line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2
    container.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
  }, [activeIndex, parsed.timed, active])

  useEffect(() => {
    linesRef.current?.scrollTo({ top: 0 })
  }, [active, song.id])

  function jumpTo(time: number): void {
    if (!onSeek) return
    onSeek(Math.max(0, time + offsetMs / 1000 + 0.05))
  }

  return (
    <aside className="side-panel lyrics-panel" aria-label="Lyrics">
      <header className="side-panel-head">
        <div className="lyrics-head-text">
          <p className="eyebrow">Lyrics</p>
          <h2>{song.title}</h2>
          <p className="modal-sub">{song.artist}</p>
        </div>
        <div className="side-panel-actions">
          {parsed.timed && (
            <button
              type="button"
              className={`icon-btn${showSync ? ' is-on' : ''}`}
              onClick={() => setShowSync((open) => !open)}
              aria-label="Lyric sync options"
              aria-expanded={showSync}
              title="Fix lyric sync for this song"
            >
              <Icon name="settings" size={18} />
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close lyrics" title="Close lyrics">
            <Icon name="close" size={19} />
          </button>
        </div>
      </header>

      {loading ? (
        <div className="detail-loading side-panel-loading" role="status">
          <Icon name="spinner" size={22} className="icon-spin" />
          <span>Looking for lyrics…</span>
        </div>
      ) : error ? (
        <div className="side-panel-empty">
          <Icon name="lyrics" size={26} />
          <p>{error}</p>
          <span>You can choose which lyric sites are used in Settings › Lyrics.</span>
        </div>
      ) : (
        <>
          <div className="tab-row lyrics-tabs" role="tablist">
            {results.map((result, position) => (
              <button
                key={result.source}
                type="button"
                role="tab"
                aria-selected={position === active}
                className={`tab-btn${position === active ? ' is-active' : ''}`}
                onClick={() => setActive(position)}
              >
                {result.source}
                {result.synced ? ' · synced' : ''}
              </button>
            ))}
          </div>

          {showSync && parsed.timed && (
            <div className="lyrics-sync-box" role="group" aria-label="Lyric sync">
              <p className="lyrics-sync-title">Fix sync for this song</p>
              <p className="lyrics-sync-value">{formatOffset(offsetMs)}</p>
              <div className="lyrics-sync-buttons">
                <button type="button" className="btn-ghost btn-small" onClick={() => changeOffset(-500)}>
                  −0.5s earlier
                </button>
                <button type="button" className="btn-ghost btn-small" onClick={() => changeOffset(500)}>
                  +0.5s later
                </button>
                <button type="button" className="btn-ghost btn-small" onClick={() => changeOffset(-100)}>
                  −0.1s
                </button>
                <button type="button" className="btn-ghost btn-small" onClick={() => changeOffset(100)}>
                  +0.1s
                </button>
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={resetOffset}
                  disabled={offsetMs === 0}
                >
                  Reset
                </button>
              </div>
              <p className="setting-hint">tosho remembers this offset for this song only.</p>
            </div>
          )}

          {parsed.timed ? (
            <>
              <p className="lyrics-sync-note">
                {parsed.estimated
                  ? 'Timing is estimated from the track length. Click a line to jump there.'
                  : 'Lyrics follow the music. Click a line to jump there.'}
              </p>
              <div className="lyrics-lines" ref={linesRef} aria-live="off">
                {parsed.lines.map((line, index) => (
                  <button
                    key={`${index}-${line.time}`}
                    type="button"
                    ref={(element) => {
                      lineRefs.current[index] = element
                    }}
                    className={`lyric-line${index === activeIndex ? ' is-active' : ''}${
                      activeIndex >= 0 && index < activeIndex ? ' is-past' : ''
                    }`}
                    onClick={() => jumpTo(line.time)}
                    title={`Jump to ${Math.floor(Math.max(0, line.time + offsetMs / 1000) / 60)}:${String(
                      Math.floor(Math.max(0, line.time + offsetMs / 1000) % 60)
                    ).padStart(2, '0')}`}
                  >
                    {line.text}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <pre className="lyrics-text">{current?.text}</pre>
          )}
        </>
      )}
    </aside>
  )
}
