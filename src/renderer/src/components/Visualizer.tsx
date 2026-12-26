import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { FullscreenVisualizerStyle, LyricResult, Song, VisualizerStyle } from '../../../shared/types'
import { activeLineIndex, parseLyrics } from '../lyricsSync'
import { Cover } from './Cover'
import { Icon } from './Icon'
import type { ButterchurnVisualizer } from 'butterchurn'

interface VisualizerProps {
  analyser: AnalyserNode | null
  style: VisualizerStyle
  className?: string
}

function mixColor(level: number, alpha = 1): string {
  if (level > 0.66) return `rgba(255, 216, 154, ${alpha})`
  if (level > 0.33) return `rgba(255, 180, 84, ${alpha})`
  return `rgba(180, 140, 255, ${alpha})`
}

function drawVisualizer(
  context: CanvasRenderingContext2D,
  analyser: AnalyserNode | null,
  style: VisualizerStyle,
  width: number,
  height: number,
  frequency: Uint8Array<ArrayBuffer> | null,
  wave: Uint8Array<ArrayBuffer> | null,
  idlePhase: number
): void {
  const gradient = context.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#ffc775')
  gradient.addColorStop(0.55, '#ff9c3f')
  gradient.addColorStop(1, '#b27cff')

  if (!analyser || !frequency || !wave) {
    context.fillStyle = 'rgba(255, 255, 255, 0.12)'
    context.fillRect(0, height - 1.5, width, 1.5)
    if (style === 'rings' || style === 'orbit') {
      context.strokeStyle = 'rgba(255, 180, 84, 0.35)'
      context.lineWidth = 1.5
      context.beginPath()
      context.arc(width / 2, height / 2, Math.max(2, Math.min(width, height) * 0.22), 0, Math.PI * 2)
      context.stroke()
    }
    return
  }

  if (style === 'wave') {
    analyser.getByteTimeDomainData(wave)
    context.strokeStyle = gradient
    context.lineWidth = Math.max(1.5, Math.min(width, height) / 120)
    context.lineJoin = 'round'
    context.beginPath()
    for (let x = 0; x < width; x += 1) {
      const index = Math.min(wave.length - 1, Math.floor((x / Math.max(1, width - 1)) * (wave.length - 1)))
      const value = wave[index] / 128 - 1
      const y = height / 2 + value * (height / 2 - 2)
      if (x === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    }
    context.stroke()
    return
  }

  analyser.getByteFrequencyData(frequency)
  const usable = Math.floor(frequency.length * 0.72)

  const levels = (count: number): number[] => {
    const out: number[] = []
    for (let i = 0; i < count; i += 1) {
      const start = Math.floor((i / count) * usable)
      const end = Math.max(start + 1, Math.floor(((i + 1) / count) * usable))
      let sum = 0
      for (let j = start; j < end; j += 1) sum += frequency[j]
      out.push(Math.min(1, sum / (end - start) / 255))
    }
    return out
  }

  if (style === 'radial') {
    const count = 48
    const values = levels(count)
    const cx = width / 2
    const cy = height / 2
    const base = Math.min(width, height) * 0.2
    const maxLen = Math.min(width, height) * 0.28
    context.lineCap = 'round'
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2
      const level = values[i]
      const inner = base
      const outer = base + Math.max(2, level * maxLen)
      context.strokeStyle = mixColor(level, 0.9)
      context.lineWidth = Math.max(1.6, Math.min(width, height) / 70)
      context.beginPath()
      context.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner)
      context.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer)
      context.stroke()
    }
    context.strokeStyle = 'rgba(255, 180, 84, 0.28)'
    context.lineWidth = 1.5
    context.beginPath()
    context.arc(cx, cy, base, 0, Math.PI * 2)
    context.stroke()
    return
  }

  if (style === 'rings') {
    const count = 12
    const values = levels(16)
    const cx = width / 2
    const cy = height / 2
    const maxR = Math.min(width, height) * 0.42
    for (let i = 0; i < count; i += 1) {
      const level = Math.max(
        ...values.slice(Math.floor((i * 16) / count), Math.max(1, Math.floor(((i + 1) * 16) / count)))
      )
      const radius = (maxR * (i + 1)) / count
      context.strokeStyle = mixColor(level, 0.2 + level * 0.75)
      context.lineWidth = Math.max(1, Math.min(width, height) / 90)
      context.beginPath()
      context.arc(cx, cy, radius + level * 4, 0, Math.PI * 2)
      context.stroke()
    }
    return
  }

  if (style === 'orbit') {
    const count = 16
    const values = levels(count)
    const cx = width / 2
    const cy = height / 2
    const base = Math.min(width, height) * 0.16
    const maxLen = Math.min(width, height) * 0.3
    for (let i = 0; i < count; i += 1) {
      const level = values[i]
      const angle = (i / count) * Math.PI * 2 + idlePhase * 0.6
      const orbit = base + level * maxLen
      const x = cx + Math.cos(angle) * orbit
      const y = cy + Math.sin(angle) * orbit * 0.72
      const radius = 2 + level * Math.min(width, height) * 0.028
      context.fillStyle = mixColor(level, 0.9)
      context.beginPath()
      context.arc(x, y, radius, 0, Math.PI * 2)
      context.fill()
    }
    context.strokeStyle = 'rgba(180, 140, 255, 0.22)'
    context.lineWidth = 1
    context.beginPath()
    context.ellipse(cx, cy, base, base * 0.72, 0, 0, Math.PI * 2)
    context.stroke()
    return
  }

  if (style === 'dots') {
    const count = 32
    const values = levels(count)
    const gap = 3
    const size = Math.max(2, Math.min(8, (width - gap * (count - 1)) / count))
    const totalWidth = count * size + gap * (count - 1)
    const offsetX = (width - totalWidth) / 2
    for (let i = 0; i < count; i += 1) {
      const level = values[i]
      const rows = Math.max(1, Math.floor(level * Math.max(1, height / (size + gap))))
      for (let row = 0; row < rows; row += 1) {
        const y = height - (row + 1) * (size + gap)
        context.fillStyle = mixColor(level, 0.35 + level * 0.6)
        context.beginPath()
        context.arc(offsetX + i * (size + gap) + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
        context.fill()
      }
    }
    return
  }

  const barCount = Math.min(64, Math.max(12, Math.floor(width / 4)))
  const values = levels(barCount)
  const gap = Math.max(1.5, width / barCount / 5)
  const barWidth = Math.max(1.5, (width - gap * (barCount - 1)) / barCount)
  context.fillStyle = gradient

  for (let i = 0; i < barCount; i += 1) {
    const level = values[i]
    const barHeight = Math.max(2, level * (height - 4))
    const x = i * (barWidth + gap)
    if (style === 'mirror') {
      const half = barHeight / 2
      context.globalAlpha = 0.95
      context.fillRect(x, height / 2 - half, barWidth, half)
      context.globalAlpha = 0.35
      context.fillRect(x, height / 2, barWidth, half)
      context.globalAlpha = 1
    } else {
      context.fillRect(x, height - barHeight, barWidth, barHeight)
    }
  }
}

function useCanvas(
  analyser: AnalyserNode | null,
  style: VisualizerStyle,
  canvasRef: React.RefObject<HTMLCanvasElement | null>
): void {
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    let frame = 0
    const frequency = analyser ? new Uint8Array(analyser.frequencyBinCount) : null
    const wave = analyser ? new Uint8Array(analyser.fftSize) : null
    const start = performance.now()

    const draw = (): void => {
      frame = window.requestAnimationFrame(draw)
      const ratio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.floor(canvas.clientWidth))
      const height = Math.max(1, Math.floor(canvas.clientHeight))
      if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
        canvas.width = Math.floor(width * ratio)
        canvas.height = Math.floor(height * ratio)
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      drawVisualizer(context, analyser, style, width, height, frequency, wave, (performance.now() - start) / 1000)
    }

    draw()
    return () => window.cancelAnimationFrame(frame)
  }, [analyser, style, canvasRef])
}

export function Visualizer({ analyser, style, className }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useCanvas(analyser, style, canvasRef)
  return <canvas ref={canvasRef} className={`visualizer ${className ?? ''}`} aria-hidden="true" />
}

const LYRICS_OFFSET_KEY = 'tosho:lyric-offset:'

function lyricOffset(songId: string): number {
  try {
    const raw = window.localStorage.getItem(LYRICS_OFFSET_KEY + songId)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

function VizLyrics({
  song,
  currentTime,
  duration
}: {
  song: Song
  currentTime: number
  duration: number
}) {
  const [results, setResults] = useState<LyricResult[]>([])
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const linesRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<Array<HTMLParagraphElement | null>>([])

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
        if (list.length === 0) setError('No lyrics found on the enabled lyrics sites.')
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load lyrics.')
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
  const offsetMs = lyricOffset(song.id)
  const activeIndex = parsed.timed ? activeLineIndex(parsed.lines, currentTime - offsetMs / 1000) : -1

  useEffect(() => {
    if (!parsed.timed || activeIndex < 0) return
    const container = linesRef.current
    const line = lineRefs.current[activeIndex]
    if (!container || !line) return
    const top = line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [activeIndex, parsed.timed, active])

  if (loading) {
    return (
      <div className="viz-lyrics viz-lyrics-empty" role="status">
        <Icon name="spinner" size={22} className="icon-spin" />
        <span>Looking for lyrics…</span>
      </div>
    )
  }
  if (error) {
    return (
      <div className="viz-lyrics viz-lyrics-empty" role="status">
        <p>{error}</p>
        <span>You can choose which lyric sites are used in Settings › Lyrics.</span>
      </div>
    )
  }

  return (
    <div className="viz-lyrics" aria-label="Lyrics">
      {results.length > 1 && (
        <div className="viz-lyrics-tabs" role="tablist" aria-label="Lyric source">
          {results.map((result, position) => (
            <button
              key={result.source}
              type="button"
              role="tab"
              aria-selected={position === active}
              className={`viz-style-btn${position === active ? ' is-active' : ''}`}
              onClick={() => setActive(position)}
            >
              {result.source}
            </button>
          ))}
        </div>
      )}
      {parsed.timed ? (
        <div className="viz-lyrics-lines" ref={linesRef} aria-live="off">
          {parsed.lines.map((line, index) => (
            <p
              key={`${index}-${line.time}`}
              ref={(element) => {
                lineRefs.current[index] = element
              }}
              className={`viz-lyric-line${index === activeIndex ? ' is-active' : ''}${
                activeIndex >= 0 && index < activeIndex ? ' is-past' : ''
              }`}
            >
              {line.text}
            </p>
          ))}
        </div>
      ) : (
        <pre className="viz-lyrics-plain">{current?.text}</pre>
      )}
    </div>
  )
}

interface VisualizerOverlayProps {
  analyser: AnalyserNode | null
  initialStyle: VisualizerStyle
  title: string
  artist: string
  song: Song | null
  currentTime: number
  duration: number
  lyricsEnabled: boolean
  butterchurnPreset: string
  onButterchurnPresetChange: (name: string) => void
  onClose: () => void
  children?: ReactNode
}

const ZOOM_MIN = 0.5
const ZOOM_MAX = 2.5

const FULLSCREEN_STYLES: Array<{ id: FullscreenVisualizerStyle; label: string }> = [
  { id: 'butterchurn', label: 'Butterchurn' },
  { id: 'bars', label: 'Bars' },
  { id: 'mirror', label: 'Mirror' },
  { id: 'wave', label: 'Wave' },
  { id: 'radial', label: 'Radial' },
  { id: 'rings', label: 'Rings' },
  { id: 'orbit', label: 'Orbit' }
]

function readPresetPack(module: unknown): Record<string, unknown> {
  const raw = module as { default?: unknown; getPresets?: () => Record<string, unknown> } | null
  const value = raw && typeof raw.getPresets === 'function' ? raw.getPresets() : (raw?.default ?? raw)
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function ButterchurnView({
  analyser,
  initialPreset,
  onPresetChange,
  zoom
}: {
  analyser: AnalyserNode | null
  initialPreset: string
  onPresetChange: (name: string) => void
  zoom: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const visualizerRef = useRef<ButterchurnVisualizer | null>(null)
  const presetsRef = useRef<Array<[string, unknown]>>([])
  const indexRef = useRef(0)
  const autoRef = useRef(!initialPreset)
  const timerRef = useRef(0)
  const onPresetChangeRef = useRef(onPresetChange)
  onPresetChangeRef.current = onPresetChange
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const [label, setLabel] = useState('')
  const [selected, setSelected] = useState('')
  const [names, setNames] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const switchingRef = useRef(false)

  const loadIndex = useCallback((index: number, blend: number) => {
    const visualizer = visualizerRef.current
    const list = presetsRef.current
    if (!visualizer || list.length === 0 || switchingRef.current) return
    const safe = ((index % list.length) + list.length) % list.length
    indexRef.current = safe
    const [name, preset] = list[safe]
    switchingRef.current = true
    setLabel(name)
    void Promise.resolve()
      .then(() => visualizer.loadPreset(preset, blend))
      .catch(() => undefined)
      .finally(() => {
        switchingRef.current = false
      })
  }, [])

  const armTimer = useCallback(() => {
    window.clearInterval(timerRef.current)
    if (!autoRef.current) return
    timerRef.current = window.setInterval(() => {
      const list = presetsRef.current
      if (list.length === 0) return
      const step = 1 + Math.floor(Math.random() * Math.max(1, Math.floor(list.length / 6)))
      loadIndex(indexRef.current + step, 2.4)
    }, 28_000)
  }, [loadIndex])

  const nextRandom = useCallback(
    (blend: number) => {
      const list = presetsRef.current
      if (list.length === 0) return
      const step = 1 + Math.floor(Math.random() * Math.max(1, Math.floor(list.length / 6)))
      const next = (indexRef.current + step) % list.length
      loadIndex(next, blend)
      if (!autoRef.current) {
        const name = list[next][0]
        setSelected(name)
        onPresetChangeRef.current(name)
      }
    },
    [loadIndex]
  )

  const choosePreset = useCallback(
    (value: string) => {
      if (!value) {
        autoRef.current = true
        setSelected('')
        onPresetChangeRef.current('')
        armTimer()
        return
      }
      autoRef.current = false
      window.clearInterval(timerRef.current)
      const index = presetsRef.current.findIndex(([name]) => name === value)
      if (index < 0) return
      setSelected(value)
      loadIndex(index, 1.4)
      onPresetChangeRef.current(value)
    },
    [armTimer, loadIndex]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !analyser) return
    let cancelled = false
    let frame = 0
    let observer: ResizeObserver | null = null

    void (async () => {
      try {
        const [butterchurnModule, basePack, extraPack, imagePack, md1Pack, nonMinimalPack] = await Promise.all([
          import('butterchurn'),
          import('butterchurn-presets/dist/base.min.js'),
          import('butterchurn-presets/dist/extra.min.js'),
          import('butterchurn-presets/dist/image.min.js'),
          import('butterchurn-presets/dist/md1.min.js'),
          import('butterchurn-presets/dist/nonMinimal.min.js')
        ])
        if (cancelled) return
        const butterchurn = butterchurnModule.default as typeof butterchurnModule.default
        const merged = new Map<string, unknown>()
        for (const pack of [basePack, extraPack, imagePack, md1Pack, nonMinimalPack]) {
          for (const [name, preset] of Object.entries(readPresetPack(pack))) {
            if (merged.has(name)) continue
            if (!preset || typeof preset !== 'object') continue
            if (!Object.prototype.hasOwnProperty.call(preset, 'init_eqs_eel')) continue
            merged.set(name, preset)
          }
        }
        const list = [...merged.entries()].sort((a, b) => a[0].localeCompare(b[0]))
        if (list.length === 0) {
          setFailed(true)
          return
        }
        presetsRef.current = list
        setNames(list.map(([name]) => name))
        const source = document.createElement('canvas')
        source.width = Math.max(320, canvas.clientWidth)
        source.height = Math.max(200, canvas.clientHeight)
        const visualizer = butterchurn.createVisualizer(analyser.context, source, {
          width: source.width,
          height: source.height,
          pixelRatio: 1,
          onlyUseWASM: true
        })
        visualizer.connectAudio(analyser)
        visualizerRef.current = visualizer
        const output = canvas.getContext('2d', { willReadFrequently: false })
        let renderWidth = source.width
        let renderHeight = source.height
        const applySize = (): void => {
          const ratio = Math.min(2, window.devicePixelRatio || 1)
          const displayWidth = Math.max(320, Math.round(canvas.clientWidth * ratio))
          const displayHeight = Math.max(200, Math.round(canvas.clientHeight * ratio))
          if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
            canvas.width = displayWidth
            canvas.height = displayHeight
          }
          if (renderWidth !== canvas.width || renderHeight !== canvas.height) {
            renderWidth = canvas.width
            renderHeight = canvas.height
            source.width = renderWidth
            source.height = renderHeight
            visualizer.setRendererSize(renderWidth, renderHeight)
          }
        }
        applySize()
        const wanted = initialPreset ? list.findIndex(([name]) => name === initialPreset) : -1
        if (wanted >= 0) {
          autoRef.current = false
          setSelected(initialPreset)
          loadIndex(wanted, 0)
        } else {
          autoRef.current = true
          setSelected('')
          loadIndex(Math.floor(Math.random() * list.length), 0)
        }
        armTimer()

        const render = (): void => {
          frame = window.requestAnimationFrame(render)
          try {
            visualizer.render()
            if (!output) return
            const zoomValue = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoomRef.current || 1))
            const cropWidth = source.width / zoomValue
            const cropHeight = source.height / zoomValue
            const cropX = (source.width - cropWidth) / 2
            const cropY = (source.height - cropHeight) / 2
            output.setTransform(1, 0, 0, 1, 0, 0)
            output.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height)
          } catch {
          }
        }
        render()
        observer = new ResizeObserver(() => applySize())
        observer.observe(canvas)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      window.clearInterval(timerRef.current)
      observer?.disconnect()
      visualizerRef.current = null
    }
  }, [analyser])

  if (failed) {
    return (
      <div className="viz-butterchurn-fallback" role="status">
        <p>Butterchurn could not start on this graphics driver.</p>
        <span>Pick another visualizer style below.</span>
      </div>
    )
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="viz-overlay-canvas viz-butterchurn-canvas"
        onClick={() => nextRandom(1.6)}
        title={label ? `Preset: ${label}. Click for a random next preset.` : 'Click for a random next preset'}
      />
      {label && <span className="viz-preset-label">Butterchurn · {label}</span>}
      <div className="viz-butterchurn-bar">
        <label className="viz-preset-pick">
          <span>Preset</span>
          <select
            className="viz-preset-select"
            value={selected}
            onChange={(event) => choosePreset(event.target.value)}
            aria-label="Butterchurn preset"
          >
            <option value="">Auto (changes every 28 s)</option>
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="viz-style-btn" onClick={() => nextRandom(1.8)}>
          Random preset
        </button>
      </div>
    </>
  )
}

export function VisualizerOverlay({
  analyser,
  initialStyle,
  title,
  artist,
  song,
  currentTime,
  duration,
  lyricsEnabled,
  butterchurnPreset,
  onButterchurnPresetChange,
  onClose,
  children
}: VisualizerOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [style, setStyle] = useState<VisualizerStyle>(initialStyle)
  const [showLyrics, setShowLyrics] = useState(false)
  const [zoom, setZoom] = useState(1)
  const zoomBy = useCallback((delta: number) => {
    setZoom((value) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round((value + delta) * 10) / 10)))
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === '+' || event.key === '=') {
        event.preventDefault()
        zoomBy(0.1)
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault()
        zoomBy(-0.1)
      } else if (event.key === '0') {
        event.preventDefault()
        setZoom(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, zoomBy])

  useCanvas(analyser, style === 'butterchurn' ? 'bars' : style, canvasRef)

  const coverArt = song?.coverArt ?? null
  const canShowLyrics = lyricsEnabled && Boolean(song)

  return (
    <div className="viz-overlay" role="dialog" aria-modal="true" aria-label="Full screen visualizer">
      {style !== 'butterchurn' && coverArt && (
        <div className="viz-bg-art" aria-hidden="true">
          <Cover id={coverArt} className="viz-bg-cover" size={900} />
          <span className="viz-bg-veil" />
        </div>
      )}
      {style === 'butterchurn' ? (
        <ButterchurnView
          analyser={analyser}
          initialPreset={butterchurnPreset}
          onPresetChange={onButterchurnPresetChange}
          zoom={zoom}
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="viz-overlay-canvas"
          style={{ transform: `scale(${zoom})` }}
          aria-hidden="true"
        />
      )}
      <div className="viz-overlay-top">
        <div className="viz-now">
          <Cover id={coverArt} className="viz-now-cover" size={220} alt={title ? `${title} cover` : ''} />
          <div className="viz-overlay-track">
            <p className="eyebrow">Now playing</p>
            <h2>{title}</h2>
            <p className="viz-overlay-artist">{artist}</p>
          </div>
        </div>
        <div className="viz-overlay-top-actions">
          {canShowLyrics && (
            <button
              type="button"
              className={`btn-ghost btn-small${showLyrics ? ' is-on' : ''}`}
              onClick={() => setShowLyrics((open) => !open)}
              aria-pressed={showLyrics}
            >
              <Icon name="lyrics" size={16} />
              <span>{showLyrics ? 'Hide lyrics' : 'Show lyrics'}</span>
            </button>
          )}
          <button type="button" className="btn-ghost btn-small viz-close" onClick={onClose}>
            <Icon name="close" size={16} />
            <span>Exit full screen</span>
          </button>
        </div>
      </div>
      {showLyrics && canShowLyrics && song && (
        <VizLyrics song={song} currentTime={currentTime} duration={duration} />
      )}
      {children ? <div className="viz-overlay-extra">{children}</div> : null}
      <div className="viz-overlay-styles" role="group" aria-label="Visualizer style">
        {FULLSCREEN_STYLES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`viz-style-btn${style === item.id ? ' is-active' : ''}`}
            onClick={() => setStyle(item.id)}
            aria-pressed={style === item.id}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="viz-zoom" role="group" aria-label="Visualizer zoom">
        <button
          type="button"
          className="viz-zoom-btn"
          onClick={() => zoomBy(-0.1)}
          disabled={zoom <= ZOOM_MIN}
          aria-label="Zoom out"
          title="Zoom out (−)"
        >
          −
        </button>
        <button
          type="button"
          className="viz-zoom-value"
          onClick={() => setZoom(1)}
          title="Reset zoom to 100% (0)"
          aria-label={`Zoom ${Math.round(zoom * 100)} percent. Press to reset.`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="viz-zoom-btn"
          onClick={() => zoomBy(0.1)}
          disabled={zoom >= ZOOM_MAX}
          aria-label="Zoom in"
          title="Zoom in (+)"
        >
          +
        </button>
      </div>
    </div>
  )
}
