import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type {
  AppSettings,
  GemNotice,
  PlayStats,
  Podcast,
  PodcastEpisode,
  RadioStation,
  Song,
  SongStat
} from '../../shared/types'
import { catPersonality as getCatPersonality, isCatPersonality, randomCatPersonality } from '../../shared/cats'
import { announce } from './a11y'
import { resolveEqBands } from './eq'
import { radioUrl, streamUrl } from './format'
import { songWeight } from './weight'

let silentHoldUrl: string | null = null

function silentLoopUrl(): string {
  if (silentHoldUrl) return silentHoldUrl
  const sampleRate = 8000
  const seconds = 2
  const samples = sampleRate * seconds
  const buffer = new ArrayBuffer(44 + samples)
  const view = new DataView(buffer)
  const writeText = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }
  writeText(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  writeText(36, 'data')
  view.setUint32(40, samples, true)
  const data = new Uint8Array(buffer, 44, samples)
  data.fill(128)
  silentHoldUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
  return silentHoldUrl
}

function genreKey(genre: string | null | undefined): string {
  const value = (genre ?? '').trim().toLowerCase()
  if (!value) return ''
  return value.split('/')[0].trim()
}

function genreTastes(
  library: Song[],
  stats: PlayStats | null,
  excluded?: Set<string>
): Map<string, { good: number; bad: number }> {
  const taste = new Map<string, { good: number; bad: number }>()
  for (const song of library) {
    if (excluded?.has(song.id)) continue
    const stat = stats?.[song.id]
    if (!stat) continue
    const key = genreKey(song.genre)
    if (!key) continue
    const entry = taste.get(key) ?? { good: 0, bad: 0 }
    entry.good += stat.completions * 2 + stat.plays + stat.loops * 3
    entry.bad += stat.skips + stat.earlySkips * 3
    taste.set(key, entry)
  }
  return taste
}

function tasteScore(song: Song, taste: Map<string, { good: number; bad: number }>): number {
  const key = genreKey(song.genre)
  if (!key) return 0
  const entry = taste.get(key)
  if (!entry) return 0
  const sum = entry.good + entry.bad
  if (sum <= 0) return 0
  return Math.max(-1, Math.min(1, (entry.good - entry.bad) / sum))
}

export interface CatDelivery {
  id: number
  song: Song | null
  stage: 'fetching' | 'dragging' | 'dropping' | 'rolling'
}

export interface PlayerEvents {
  onPlay: () => void
  onPause: () => void
  onTimeUpdate: () => void
  onDurationChange: () => void
  onLoadedMetadata: () => void
  onWaiting: () => void
  onPlaying: () => void
  onCanPlay: () => void
  onEnded: () => void
  onError: () => void
}

export interface StartOptions {
  shuffle?: boolean
  randomStart?: boolean
}

export type SleepOption = number | 'end' | null

export type RepeatMode = 'off' | 'all' | 'one'

export interface PlayerState {
  audioRef: RefObject<HTMLAudioElement | null>
  events: PlayerEvents
  currentSong: Song | null
  queue: Song[]
  index: number
  isPlaying: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  volume: number
  error: string | null
  shuffleActive: boolean
  autoDjActive: boolean
  repeatMode: RepeatMode
  sleepRemaining: number | null
  sleepAtTrackEnd: boolean
  analyser: AnalyserNode | null
  statsVersion: number
  gemNotice: GemNotice | null
  dismissGemNotice: () => void
  catDelivery: CatDelivery | null
  start: (songs: Song[], startIndex: number, options?: StartOptions) => void
  startRadio: (station: RadioStation) => void
  startPodcastEpisode: (podcast: Podcast, episode: PodcastEpisode) => void
  toggle: () => void
  play: () => void
  pause: () => void
  resumeAfterInterruption: () => void
  next: () => void
  previous: () => void
  seek: (time: number) => void
  setVolume: (value: number) => void
  toggleShuffle: () => void
  setShuffle: (active: boolean) => void
  cycleRepeat: () => void
  setRepeat: (mode: RepeatMode) => void
  playIntentRef: { current: boolean }
  silentHoldRef: { current: boolean }
  toggleAutoDj: () => void
  enqueue: (songs: Song[], playNext?: boolean) => void
  removeFromQueue: (queueIndex: number) => void
  moveInQueue: (from: number, to: number) => void
  playAt: (queueIndex: number) => void
  clearQueue: () => void
  setSleepTimer: (option: SleepOption) => void
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const PLAYBACK_KEY = 'tosho.playback.v1'
const PLAYBACK_QUEUE_LIMIT = 2000
const PLAYBACK_SAVE_INTERVAL_MS = 15000

interface SavedPlayback {
  v: 1
  session: string
  queue: Song[]
  index: number
  position: number
  shuffle: boolean
  repeat: RepeatMode
  volume: number
  savedAt: number
}

function cleanSavedSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  if (typeof item.id !== 'string' || !item.id || typeof item.title !== 'string') return null
  return raw as Song
}

function loadSavedPlayback(sessionKey: string): SavedPlayback | null {
  if (!sessionKey) return null
  try {
    const text = localStorage.getItem(PLAYBACK_KEY)
    if (!text) return null
    const raw = JSON.parse(text) as Partial<SavedPlayback> | null
    if (!raw || raw.v !== 1 || raw.session !== sessionKey || !Array.isArray(raw.queue)) return null
    const queue = raw.queue
      .slice(0, PLAYBACK_QUEUE_LIMIT)
      .map(cleanSavedSong)
      .filter((song): song is Song => song !== null)
    if (queue.length === 0) return null
    const index = typeof raw.index === 'number' && Number.isFinite(raw.index) ? Math.min(Math.max(Math.trunc(raw.index), 0), queue.length - 1) : 0
    const position = typeof raw.position === 'number' && Number.isFinite(raw.position) ? Math.max(0, raw.position) : 0
    const repeat: RepeatMode = raw.repeat === 'all' || raw.repeat === 'one' ? raw.repeat : 'off'
    const volume = typeof raw.volume === 'number' && Number.isFinite(raw.volume) ? Math.min(Math.max(raw.volume, 0), 1) : 0.8
    return { v: 1, session: sessionKey, queue, index, position, shuffle: Boolean(raw.shuffle), repeat, volume, savedAt: Number(raw.savedAt) || 0 }
  } catch {
    return null
  }
}

export function usePlayer(settings: AppSettings, sessionKey = ''): PlayerState {
  const audioRef = useRef<HTMLAudioElement>(null)
  const restoredRef = useRef<SavedPlayback | null | undefined>(undefined)
  if (restoredRef.current === undefined) restoredRef.current = loadSavedPlayback(sessionKey)
  const restored = restoredRef.current
  const [queue, setQueueState] = useState<Song[]>(restored ? restored.queue : [])
  const [index, setIndexState] = useState(restored ? restored.index : 0)
  const [playRequest, setPlayRequest] = useState(0)
  const playRequestRef = useRef(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const [currentTime, setCurrentTime] = useState(restored ? restored.position : 0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(restored ? restored.volume : 0.8)
  const [error, setError] = useState<string | null>(null)
  const [shuffleActive, setShuffleActive] = useState(restored ? restored.shuffle : false)
  const [repeatMode, setRepeatModeState] = useState<RepeatMode>(restored ? restored.repeat : 'off')
  const [autoDjOn, setAutoDjOn] = useState(settings.autoDjEnabled)
  const [statsVersion, setStatsVersion] = useState(0)
  const [gemNotice, setGemNotice] = useState<GemNotice | null>(null)
  const [catDelivery, setCatDelivery] = useState<CatDelivery | null>(null)
  const autoDjGemCountRef = useRef(0)
  const catEndCountRef = useRef(3)
  const catPickActiveRef = useRef(false)
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null)
  const [sleepAtTrackEnd, setSleepAtTrackEnd] = useState(false)
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)

  const queueRef = useRef<Song[]>(restored ? restored.queue : [])
  const indexRef = useRef(restored ? restored.index : 0)
  const shuffleRef = useRef(restored ? restored.shuffle : false)
  const playIntentRef = useRef(false)
  const silentHoldRef = useRef(false)
  const silentPositionRef = useRef(0)
  const lastSecondRef = useRef(-1)
  const volumeRef = useRef(restored ? restored.volume : 0.8)
  const positionRef = useRef(restored ? restored.position : 0)
  const lastParkedRef = useRef(0)
  const restoreHoldRef = useRef(Boolean(restored))
  const pendingSeekRef = useRef<number | null>(restored && restored.position > 0 ? restored.position : null)
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const listenedRef = useRef(0)
  const sessionPlayedRef = useRef<Set<string>>(new Set())
  const statsRef = useRef<PlayStats | null>(null)
  const sleepAtTrackEndRef = useRef(false)
  const repeatRef = useRef<RepeatMode>('off')
  repeatRef.current = repeatMode
  const autoDjRef = useRef(settings.autoDjEnabled)
  autoDjRef.current = autoDjOn && settings.autoDjEnabled

  const ctxRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null)
  const bassRef = useRef<BiquadFilterNode | null>(null)
  const midRef = useRef<BiquadFilterNode | null>(null)
  const trebleRef = useRef<BiquadFilterNode | null>(null)
  const monoRef = useRef<GainNode | null>(null)
  const pannerRef = useRef<PannerNode | null>(null)
  const compressorRef = useRef<DynamicsCompressorNode | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const outputRef = useRef<GainNode | null>(null)
  const fadingOutRef = useRef(false)
  const orbitRef = useRef<number | null>(null)
  const graphFailedRef = useRef(false)

  const currentSong = queue[index] ?? null
  const currentSongId = currentSong?.id ?? null

  const setQueue = useCallback((next: Song[]) => {
    queueRef.current = next
    setQueueState(next)
  }, [])

  const setIndex = useCallback((next: number) => {
    indexRef.current = next
    setIndexState(next)
  }, [])

  const nextPlayRequest = useCallback(() => {
    playRequestRef.current += 1
    setPlayRequest(playRequestRef.current)
    return playRequestRef.current
  }, [])

  const startAudioInGesture = useCallback((song: Song | undefined, request: number) => {
    if (!document.documentElement.classList.contains('is-ios')) return
    const audio = audioRef.current
    if (!audio || !song) return
    const source = song.streamUrl ?? streamUrl(song.id)
    if (!source) return
    if (silentHoldRef.current) {
      silentHoldRef.current = false
      audio.loop = false
    }
    audio.dataset.songId = song.id
    audio.dataset.playRequest = String(request)
    audio.src = source
    audio.load()
    const playback = audio.play()
    if (playback) void playback.catch(() => undefined)
  }, [])

  const savePlayback = useCallback(() => {
    if (!sessionKey) return
    const list = queueRef.current
    if (list.length === 0) {
      try {
        localStorage.removeItem(PLAYBACK_KEY)
      } catch {
      }
      return
    }
    const at = Math.min(Math.max(indexRef.current, 0), list.length - 1)
    const song = list[at]
    const isLiveStream = Boolean(song?.streamUrl) && !song?.episodeId
    const data: SavedPlayback = {
      v: 1,
      session: sessionKey,
      queue: list.slice(0, PLAYBACK_QUEUE_LIMIT),
      index: at,
      position: isLiveStream ? 0 : Math.max(0, positionRef.current),
      shuffle: shuffleRef.current,
      repeat: repeatRef.current,
      volume: volumeRef.current,
      savedAt: Date.now()
    }
    try {
      localStorage.setItem(PLAYBACK_KEY, JSON.stringify(data))
    } catch {
    }
    lastParkedRef.current = Date.now()
  }, [sessionKey])

  useEffect(() => {
    shuffleRef.current = shuffleActive
    repeatRef.current = repeatMode
    volumeRef.current = volume
    savePlayback()
  }, [queue, index, shuffleActive, repeatMode, volume, savePlayback])

  useEffect(() => {
    const park = (): void => {
      const audio = audioRef.current
      if (audio) positionRef.current = audio.currentTime
      savePlayback()
    }
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') park()
    }
    window.addEventListener('pagehide', park)
    window.addEventListener('beforeunload', park)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', park)
      window.removeEventListener('beforeunload', park)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [savePlayback])

  const applyGraph = useCallback(() => {
    const ctx = ctxRef.current
    const source = sourceRef.current
    const bass = bassRef.current
    const mid = midRef.current
    const treble = trebleRef.current
    const mono = monoRef.current
    const panner = pannerRef.current
    const compressor = compressorRef.current
    const master = masterRef.current
    const output = outputRef.current
    const node = analyserRef.current
    if (!ctx || !source || !bass || !mid || !treble || !mono || !panner || !compressor || !master || !output || !node) return

    const current = settingsRef.current
    const [low, middle, high] = resolveEqBands(current)
    bass.gain.value = low
    mid.gain.value = middle
    treble.gain.value = high
    const gainDb = Math.min(12, Math.max(-40, current.outputGainDb || 0))
    output.gain.value = 10 ** (gainDb / 20)

    mono.channelCount = current.monoAudio ? 1 : 2
    mono.channelCountMode = current.monoAudio ? 'explicit' : 'max'
    mono.channelInterpretation = 'speakers'

    for (const item of [source, bass, mid, treble, mono, panner, compressor, master, output, node]) item.disconnect()
    source.connect(bass)
    bass.connect(mid)
    mid.connect(treble)
    treble.connect(mono)
    if (current.spatialAudio) {
      mono.connect(panner)
      panner.connect(compressor)
    } else {
      mono.connect(compressor)
    }
    compressor.connect(master)
    master.connect(output)
    output.connect(node)
    node.connect(ctx.destination)

    if (orbitRef.current !== null) {
      window.clearInterval(orbitRef.current)
      orbitRef.current = null
    }
    if (current.spatialAudio) {
      let angle = 0
      panner.positionX.value = 0
      panner.positionY.value = 0
      panner.positionZ.value = -1
      orbitRef.current = window.setInterval(() => {
        angle += 0.045
        panner.positionX.value = Math.sin(angle)
        panner.positionZ.value = -Math.cos(angle)
      }, 50)
    } else {
      panner.positionX.value = 0
      panner.positionY.value = 0
      panner.positionZ.value = 0
    }
  }, [])

  const ensureGraph = useCallback(() => {
    if (ctxRef.current || graphFailedRef.current) return
    if (document.documentElement.classList.contains('is-ios')) return
    const audio = audioRef.current
    if (!audio) return
    let ctx: AudioContext | null = null
    let source: MediaElementAudioSourceNode | null = null
    try {
      ctx = new AudioContext()
      source = ctx.createMediaElementSource(audio)
      const bass = ctx.createBiquadFilter()
      bass.type = 'lowshelf'
      bass.frequency.value = 120
      const mid = ctx.createBiquadFilter()
      mid.type = 'peaking'
      mid.frequency.value = 1000
      mid.Q.value = 1
      const treble = ctx.createBiquadFilter()
      treble.type = 'highshelf'
      treble.frequency.value = 6000
      const mono = ctx.createGain()
      const panner = ctx.createPanner()
      panner.panningModel = 'HRTF'
      panner.distanceModel = 'inverse'
      panner.refDistance = 1
      const compressor = ctx.createDynamicsCompressor()
      const master = ctx.createGain()
      master.gain.value = 1
      const output = ctx.createGain()
      output.gain.value = 1
      const node = ctx.createAnalyser()
      node.fftSize = 256
      node.smoothingTimeConstant = 0.8

      ctxRef.current = ctx
      sourceRef.current = source
      bassRef.current = bass
      midRef.current = mid
      trebleRef.current = treble
      monoRef.current = mono
      pannerRef.current = panner
      compressorRef.current = compressor
      masterRef.current = master
      outputRef.current = output
      analyserRef.current = node
      setAnalyser(node)
      applyGraph()
    } catch {
      graphFailedRef.current = true
      try {
        source?.connect(ctx!.destination)
      } catch {
      }
    }
  }, [applyGraph])

  const audioSettingsKey = `${settings.audioPreset}|${resolveEqBands(settings).join(',')}|${settings.spatialAudio}|${settings.monoAudio}|${settings.outputGainDb}`
  useEffect(() => {
    applyGraph()
  }, [audioSettingsKey, applyGraph])

  const startFade = useCallback((target: number, seconds: number) => {
    const ctx = ctxRef.current
    const master = masterRef.current
    if (!ctx || !master) return
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(master.gain.value, now)
    if (seconds <= 0.05) master.gain.linearRampToValueAtTime(target, now)
    else master.gain.linearRampToValueAtTime(target, now + seconds)
  }, [])

  const applyRate = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    const current = settingsRef.current
    const speed = Math.min(2, Math.max(0.5, current.playbackSpeed || 1))
    const semitones = Math.min(12, Math.max(-12, current.pitchSemitones || 0))
    audio.preservesPitch = semitones === 0
    audio.playbackRate = speed * 2 ** (semitones / 12)
  }, [])

  useEffect(() => {
    applyRate()
  }, [settings.playbackSpeed, settings.pitchSemitones, currentSongId, applyRate])

  useEffect(() => {
    setAutoDjOn(settings.autoDjEnabled)
  }, [settings.autoDjEnabled])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !currentSong) return

    const source = currentSong.streamUrl ?? streamUrl(currentSong.id)
    if (!source) {
      setError('Could not play this track. Sign in again and try.')
      setIsPlaying(false)
      setIsBuffering(false)
      return
    }
    if (restoreHoldRef.current) {
      if (audio.dataset.songId !== currentSong.id || audio.error !== null) {
        audio.dataset.songId = currentSong.id
        audio.dataset.playRequest = String(playRequest)
        audio.src = source
        audio.load()
        const saved = positionRef.current
        listenedRef.current = saved
        if (saved > 0) pendingSeekRef.current = saved
        setCurrentTime(saved)
      }
      ensureGraph()
      applyRate()
      setIsBuffering(false)
      setIsPlaying(false)
      setError(null)
      return
    }

    const needsLoad =
      audio.dataset.songId !== currentSong.id ||
      audio.dataset.playRequest !== String(playRequest) && Boolean(currentSong.streamUrl) && !currentSong.episodeId ||
      audio.error !== null
    if (needsLoad) {
      audio.dataset.songId = currentSong.id
      audio.dataset.playRequest = String(playRequest)
      audio.src = source
      audio.load()
      listenedRef.current = 0
      setIsBuffering(true)
    }

    ensureGraph()
    applyRate()
    if (needsLoad) {
      fadingOutRef.current = false
      const crossfade = settingsRef.current.crossfadeSeconds
      if (crossfade > 0) {
        startFade(0, 0)
        startFade(1, crossfade)
      } else {
        startFade(1, 0)
      }
    }
    if (ctxRef.current && ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume().catch(() => undefined)
    }

    setError(null)
    const playback = audio.play()
    if (playback) {
      void playback.catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'NotAllowedError') {
          const songId = currentSong.id
          const retry = (): void => {
            document.removeEventListener('pointerdown', retry, true)
            if (audio.dataset.songId !== songId || !audio.paused) return
            const next = audio.play()
            if (next) {
              void next.catch((again: unknown) => {
                if (again instanceof DOMException && again.name === 'NotAllowedError') {
                  document.addEventListener('pointerdown', retry, true)
                }
              })
            }
          }
          document.addEventListener('pointerdown', retry, true)
          return
        }
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          return
        }
        if (audio.dataset.songId !== currentSong.id) return
        setError('Could not play this track. Check the server connection.')
        setIsPlaying(false)
        setIsBuffering(false)
      })
    }
  }, [currentSongId, playRequest, currentSong, ensureGraph, applyRate, startFade])

  useEffect(() => {
    const audio = audioRef.current
    if (audio) audio.volume = volume
  }, [volume])

  useEffect(() => {
    return () => {
      if (orbitRef.current !== null) window.clearInterval(orbitRef.current)
    }
  }, [])

  useEffect(() => {
    if (sleepEndAt === null) return
    const tick = (): void => {
      const remaining = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000))
      setSleepRemaining(remaining)
      if (remaining <= 0) {
        const audio = audioRef.current
        silentHoldRef.current = false
        if (audio) {
          audio.loop = false
          if (!audio.paused) audio.pause()
        }
        playIntentRef.current = false
        setSleepEndAt(null)
        setSleepRemaining(null)
      }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [sleepEndAt])

  const bumpStats = useCallback(() => setStatsVersion((value) => value + 1), [])

  const recordSkip = useCallback((song: Song | undefined) => {
    if (!song || song.streamUrl) return
    const half = song.duration > 0 ? song.duration / 2 : 30
    if (listenedRef.current >= half) return
    const early = listenedRef.current < 10
    statsRef.current = null
    void window.tosho
      .recordSkip(song.id, early)
      .then(bumpStats)
      .catch(() => undefined)
  }, [bumpStats])

  useEffect(() => {
    if (!currentSong || currentSong.streamUrl) return
    const timer = window.setTimeout(() => {
      const list = queueRef.current
      const at = indexRef.current
      if (list.length === 0) return
      let nextSong: Song | undefined = list[at + 1]
      if (!nextSong && (repeatRef.current === 'all' || (autoDjRef.current && settingsRef.current.autoDjEnabled))) {
        nextSong = list[0]
      }
      if (!nextSong || nextSong.streamUrl || nextSong.id === currentSong.id) return
      if (nextSong.id === currentSong.id) return
      void window.tosho.prefetchSong(nextSong.id).catch(() => undefined)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [currentSong])

  const advanceTo = useCallback(
    (nextIndex: number) => {
      silentHoldRef.current = false
      const currentAudio = audioRef.current
      if (currentAudio) currentAudio.loop = false
      setIndex(nextIndex)
      restoreHoldRef.current = false
      pendingSeekRef.current = null
      positionRef.current = 0
      listenedRef.current = 0
      setCurrentTime(0)
      setDuration(0)
      setError(null)
      setIsBuffering(true)
      playIntentRef.current = true
      const request = nextPlayRequest()
      startAudioInGesture(queueRef.current[nextIndex], request)
    },
    [setIndex, nextPlayRequest, startAudioInGesture]
  )

  const playAutoDj = useCallback(async (): Promise<boolean> => {
    try {
      const library = await window.tosho.getLibrarySongs()
      if (!library || library.length === 0) return false
      let stats = statsRef.current
      if (!stats) {
        stats = await window.tosho.getStats()
        statsRef.current = stats
      }
      const currentId = queueRef.current[indexRef.current]?.id
      const candidates = library.filter((song) => !song.streamUrl && song.id !== currentId)
      if (candidates.length === 0) return false

      const excludedIds = await window.tosho.getTasteExcluded().catch(() => [])
      const excluded = new Set(excludedIds)
      const taste = genreTastes(library, stats, excluded)
      const genreBoost = (song: Song): number => 1 + tasteScore(song, taste) * 0.9

      const recentArtists = new Set(
        queueRef.current
          .slice(Math.max(0, indexRef.current - 2), indexRef.current + 1)
          .map((song) => song.artist.toLowerCase())
      )
      const played = sessionPlayedRef.current

      const pickWithRoll = (pool: Song[], weightFor: (song: Song) => number): Song | null => {
        if (pool.length === 0) return null
        const weights = pool.map((song) => Math.max(0.02, weightFor(song)))
        const total = weights.reduce((sum, weight) => sum + weight, 0)
        let roll = Math.random() * total
        for (let i = 0; i < pool.length; i += 1) {
          roll -= weights[i]
          if (roll <= 0) return pool[i]
        }
        return pool[pool.length - 1]
      }

      const baseWeight = (song: Song, stat?: SongStat | null): number => {
        let weight = Math.max(0.2, 1 + (stat?.score ?? 0) * 0.8)
        weight *= genreBoost(song)
        if (played.has(song.id)) weight *= 0.12
        if (stat && stat.skips > stat.plays + 1) weight *= 0.35
        if (recentArtists.has(song.artist.toLowerCase())) weight *= 0.3
        return weight
      }

      const gemPool = candidates.filter((song) => {
        const stat = stats?.[song.id]
        if ((stat?.plays ?? 0) > 0) return false
        if (played.has(song.id)) return false
        if (songWeight(song, stat) < 55) return false
        const key = genreKey(song.genre)
        if (!key) return true
        return genreBoost(song) >= 0.85
      })
      autoDjGemCountRef.current += 1
      const explore = gemPool.length > 0 && (Math.random() < 0.32 || autoDjGemCountRef.current % 4 === 0)
      const chosen = explore
        ? pickWithRoll(gemPool, (song) => {
            const stat = stats?.[song.id]
            const quality = songWeight(song, stat) / 55
            return baseWeight(song, stat) * quality * 1.6
          })
        : null
      const picked =
        chosen ??
        pickWithRoll(candidates, (song) => baseWeight(song, stats?.[song.id]))
      if (!picked) return false
      const isGem = Boolean(chosen)

      const nextQueue = [...queueRef.current, picked]
      setQueue(nextQueue)
      setIndex(nextQueue.length - 1)
      sessionPlayedRef.current.add(picked.id)
      listenedRef.current = 0
      setCurrentTime(0)
      setDuration(0)
      setError(null)
      setIsBuffering(true)
      setGemNotice(
        isGem
          ? {
              songId: picked.id,
              title: picked.title,
              artist: picked.artist,
              reason: 'Auto DJ thinks you\'ll like this hidden gem'
            }
          : null
      )
      nextPlayRequest()
      return true
    } catch {
      return false
    }
  }, [setIndex, setQueue, nextPlayRequest])

  const startCatPick = useCallback(async (): Promise<void> => {
    catPickActiveRef.current = true
    const id = Date.now()
    setCatDelivery({ id, song: null, stage: 'dragging' })
    setIsPlaying(false)
    setIsBuffering(false)
    setCurrentTime(0)
    const audio = audioRef.current
    if (audio) audio.pause()
    const finish = (): void => {
      setCatDelivery(null)
      catPickActiveRef.current = false
    }
    try {
      const library = await window.tosho.getLibrarySongs()
      const stats = await window.tosho.getStats().catch(() => null)
      const excludedIds = await window.tosho.getTasteExcluded().catch(() => [])
      const excluded = new Set(excludedIds)
      const taste = genreTastes(library, stats, excluded)
      const currentId = queueRef.current[indexRef.current]?.id
      const pool = library.filter((song) => !song.streamUrl && song.id !== currentId)
      if (pool.length === 0) {
        finish()
        const list = queueRef.current
        const at = indexRef.current
        if (at < list.length - 1) advanceTo(at + 1)
        else if (repeatRef.current === 'all') advanceTo(0)
        return
      }
      let wanted = settingsRef.current.catPersonality
      if (!isCatPersonality(wanted)) wanted = randomCatPersonality()
      const personality = getCatPersonality(wanted)
      const weightFor = (song: Song): number => {
        const genre = (song.genre ?? '').toLowerCase()
        if (wanted === 'chaos') return 1
        if (wanted === 'match') {
          const score = tasteScore(song, taste)
          return score > 0 ? 1 + score * 6 : score < 0 ? 0.08 : 0.8
        }
        if (wanted === 'opposite') {
          const score = tasteScore(song, taste)
          if (score < 0) return 1 + Math.abs(score) * 7
          if (score > 0) return 0.05
          return stats?.[song.id] ? 0.4 : 2.2
        }
        if (!genre) return 0.6
        const hit = personality.genres.some((word) => genre.includes(word))
        return hit ? 8 : 0.25
      }
      const weights = pool.map((song) => Math.max(0.02, weightFor(song)))
      const total = weights.reduce((sum, weight) => sum + weight, 0)
      let roll = Math.random() * total
      let picked = pool[pool.length - 1]
      for (let i = 0; i < pool.length; i += 1) {
        roll -= weights[i]
        if (roll <= 0) {
          picked = pool[i]
          break
        }
      }
      let catCanFetch = false
      if (settingsRef.current.blackCatMode) {
        catCanFetch = await new Promise<boolean>((resolve) => {
          let settled = false
          const settle = (value: boolean): void => {
            if (settled) return
            settled = true
            window.removeEventListener('tosho:cat-fetch', onDecision)
            window.clearTimeout(timer)
            resolve(value)
          }
          const onDecision = (event: Event): void => {
            const detail = (event as CustomEvent<{ id?: number; ok?: boolean }>).detail
            if (!detail || detail.id !== id) return
            settle(Boolean(detail.ok))
          }
          const timer = window.setTimeout(() => settle(false), 1500)
          window.addEventListener('tosho:cat-fetch', onDecision)
          setCatDelivery({ id, song: null, stage: 'fetching' })
        })
      }
      if (!catCanFetch) {
        setCatDelivery({ id, song: picked, stage: 'rolling' })
        await new Promise((resolve) => window.setTimeout(resolve, 1000))
        const list = queueRef.current
        const at = indexRef.current
        const nextQueue = [...list.slice(0, at + 1), picked, ...list.slice(at + 1)]
        setQueue(nextQueue)
        advanceTo(at + 1)
        await new Promise((resolve) => window.setTimeout(resolve, 500))
        finish()
        return
      }
      setCatDelivery({ id, song: picked, stage: 'dragging' })
      await new Promise((resolve) => window.setTimeout(resolve, 1700))
      setCatDelivery({ id, song: picked, stage: 'dropping' })
      await new Promise((resolve) => window.setTimeout(resolve, 420))
      const list = queueRef.current
      const at = indexRef.current
      const nextQueue = [...list.slice(0, at + 1), picked, ...list.slice(at + 1)]
      setQueue(nextQueue)
      advanceTo(at + 1)
      await new Promise((resolve) => window.setTimeout(resolve, 700))
      finish()
    } catch {
      finish()
    }
  }, [advanceTo, setQueue])

  const handleEnded = useCallback(() => {
    const list = queueRef.current
    const at = indexRef.current
    const song = list[at]

    if (sleepAtTrackEndRef.current) {
      sleepAtTrackEndRef.current = false
      setSleepAtTrackEnd(false)
      const audio = audioRef.current
      if (audio) {
        audio.pause()
        audio.currentTime = 0
      }
      setCurrentTime(0)
      setIsPlaying(false)
      setIsBuffering(false)
      playIntentRef.current = false
      return
    }

    if (list.length === 0) return

    if (repeatRef.current === 'one' && song) {
      const audio = audioRef.current
      if (audio) {
        audio.currentTime = 0
        listenedRef.current = 0
        setCurrentTime(0)
        const playback = audio.play()
        if (playback) void playback.catch(() => undefined)
      }
      if (!song.streamUrl) {
        statsRef.current = null
        void window.tosho.recordLoop(song.id).then(bumpStats).catch(() => undefined)
      }
      return
    }

    if (song && !song.streamUrl) {
      statsRef.current = null
      void window.tosho.recordPlay(song.id, true).then(bumpStats).catch(() => undefined)
      if (settingsRef.current.scrobbleToServer) {
        void window.tosho.scrobble(song.id).catch(() => undefined)
      }
    }

    if (settingsRef.current.blackCatMode && !catPickActiveRef.current) {
      catEndCountRef.current += 1
      const pick =
        settingsRef.current.catFullControl || catEndCountRef.current >= 4 || Math.random() < 0.32
      if (pick) {
        catEndCountRef.current = 0
        void startCatPick()
        return
      }
    }

    if (at < list.length - 1) {
      advanceTo(at + 1)
      return
    }
    if (repeatRef.current === 'all') {
      advanceTo(0)
      return
    }
    if (autoDjRef.current && settingsRef.current.autoDjEnabled) {
      void playAutoDj().then((ok) => {
        if (!ok) {
          const audio = audioRef.current
          if (audio) audio.currentTime = 0
          setCurrentTime(0)
          setIsPlaying(false)
          setIsBuffering(false)
          playIntentRef.current = false
        }
      })
      return
    }
    const audio = audioRef.current
    if (audio) audio.currentTime = 0
    setCurrentTime(0)
    setIsPlaying(false)
    setIsBuffering(false)
    playIntentRef.current = false
  }, [advanceTo, playAutoDj, bumpStats, startCatPick])

  const start = useCallback(
    (songs: Song[], startIndex: number, options?: StartOptions) => {
      if (songs.length === 0) return
      const previous = queueRef.current[indexRef.current]
      const first = songs[Math.min(Math.max(startIndex, 0), songs.length - 1)]
      if (previous && previous.id !== first?.id) recordSkip(previous)
      let ordered: Song[]
      let nextIndex: number

      if (options?.shuffle) {
        ordered = shuffleArray(songs)
        if (options.randomStart) {
          nextIndex = Math.floor(Math.random() * ordered.length)
        } else {
          const wanted = songs[Math.min(Math.max(startIndex, 0), songs.length - 1)]
          ordered = [wanted, ...ordered.filter((song) => song.id !== wanted.id)]
          nextIndex = 0
        }
      } else {
        ordered = [...songs]
        nextIndex = Math.min(Math.max(startIndex, 0), ordered.length - 1)
      }

      silentHoldRef.current = false
      const startAudio = audioRef.current
      if (startAudio) startAudio.loop = false
      restoreHoldRef.current = false
      pendingSeekRef.current = null
      positionRef.current = 0
      lastSecondRef.current = -1
      setShuffleActive(Boolean(options?.shuffle))
      setGemNotice(null)
      sessionPlayedRef.current = new Set()
      setQueue(ordered)
      const safeIndex = Math.min(Math.max(nextIndex, 0), ordered.length - 1)
      setIndex(safeIndex)
      const chosen = ordered[safeIndex]
      if (chosen) sessionPlayedRef.current.add(chosen.id)
      setCurrentTime(0)
      setDuration(0)
      setError(null)
      setIsBuffering(true)
      playIntentRef.current = true
      const request = nextPlayRequest()
      startAudioInGesture(chosen, request)
    },
    [recordSkip, setIndex, setQueue, nextPlayRequest, startAudioInGesture]
  )

  const startRadio = useCallback(
    (station: RadioStation) => {
      const song: Song = {
        id: `radio-${station.id}`,
        title: station.name,
        album: '',
        albumId: null,
        artist: 'Radio station',
        artistId: null,
        coverArt: null,
        track: null,
        duration: 0,
        year: null,
        streamUrl: radioUrl(station.streamUrl)
      }
      silentHoldRef.current = false
      const radioAudio = audioRef.current
      if (radioAudio) radioAudio.loop = false
      setShuffleActive(false)
      setGemNotice(null)
      sessionPlayedRef.current = new Set()
      setQueue([song])
      setIndex(0)
      setCurrentTime(0)
      setDuration(0)
      setError(null)
      setIsBuffering(true)
      playIntentRef.current = true
      const request = nextPlayRequest()
      startAudioInGesture(song, request)
    },
    [setIndex, setQueue, nextPlayRequest, startAudioInGesture]
  )

  const startPodcastEpisode = useCallback(
    (podcast: Podcast, episode: PodcastEpisode) => {
      const song: Song = {
        id: `podcast-${episode.id}`,
        title: episode.title,
        album: podcast.title,
        albumId: null,
        artist: podcast.creator,
        artistId: null,
        coverArt: null,
        track: null,
        duration: episode.duration ?? 0,
        year: episode.publishedAt ? new Date(episode.publishedAt).getFullYear() : null,
        streamUrl: radioUrl(episode.audioUrl),
        podcastId: podcast.id,
        episodeId: episode.id
      }
      silentHoldRef.current = false
      const podcastAudio = audioRef.current
      if (podcastAudio) podcastAudio.loop = false
      restoreHoldRef.current = false
      pendingSeekRef.current = null
      positionRef.current = 0
      lastSecondRef.current = -1
      setShuffleActive(false)
      setGemNotice(null)
      sessionPlayedRef.current = new Set()
      setQueue([song])
      setIndex(0)
      setCurrentTime(0)
      setDuration(0)
      setError(null)
      setIsBuffering(true)
      playIntentRef.current = true
      const request = nextPlayRequest()
      startAudioInGesture(song, request)
    },
    [setIndex, setQueue, nextPlayRequest, startAudioInGesture]
  )

  const play = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !currentSong) return
    if (silentHoldRef.current) {
      silentHoldRef.current = false
      audio.loop = false
      restoreHoldRef.current = false
      const source = currentSong.streamUrl ?? streamUrl(currentSong.id)
      const saved = silentPositionRef.current
      positionRef.current = saved
      pendingSeekRef.current = saved > 0 ? saved : null
      listenedRef.current = saved
      lastSecondRef.current = Math.floor(saved)
      playIntentRef.current = true
      audio.dataset.songId = currentSong.id
      audio.dataset.playRequest = String(playRequestRef.current)
      setCurrentTime(saved)
      setError(null)
      setIsBuffering(true)
      if (source) {
        audio.src = source
        audio.load()
        const playback = audio.play()
        if (playback) {
          void playback.catch((reason: unknown) => {
            if (reason instanceof DOMException && (reason.name === 'AbortError' || reason.name === 'NotAllowedError')) return
            if (audio.dataset.songId !== currentSong.id) return
            setError('Could not play this track. Check the server connection.')
            setIsPlaying(false)
            setIsBuffering(false)
            playIntentRef.current = false
          })
        }
      }
      return
    }
    if (!audio.paused) return
    restoreHoldRef.current = false
    if (ctxRef.current && ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume().catch(() => undefined)
    }
    if (document.documentElement.classList.contains('is-ios') && audio.getAttribute('src')) {
      const playback = audio.play()
      if (playback) void playback.catch(() => undefined)
    }
    playIntentRef.current = true
    nextPlayRequest()
  }, [currentSong, nextPlayRequest])

  const pause = useCallback(() => {
    if (silentHoldRef.current) return
    const audio = audioRef.current
    const song = queueRef.current[indexRef.current]
    const isIos = document.documentElement.classList.contains('is-ios')
    if (isIos && audio && song && playIntentRef.current && !audio.paused && audio.getAttribute('src')) {
      const pos = Number.isFinite(audio.currentTime) ? audio.currentTime : positionRef.current
      positionRef.current = pos
      silentPositionRef.current = pos
      silentHoldRef.current = true
      restoreHoldRef.current = false
      playIntentRef.current = false
      lastSecondRef.current = Math.floor(pos)
      setCurrentTime(pos)
      setIsPlaying(false)
      setIsBuffering(false)
      setError(null)
      audio.loop = true
      audio.src = silentLoopUrl()
      audio.load()
      const playback = audio.play()
      if (playback) {
        void playback.catch(() => {
          if (!silentHoldRef.current) return
          silentHoldRef.current = false
          audio.loop = false
          audio.pause()
        })
      }
      savePlayback()
      return
    }
    playIntentRef.current = false
    if (audio && !audio.paused) audio.pause()
  }, [savePlayback])

  const resumeAfterInterruption = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    restoreHoldRef.current = false
    const ctx = ctxRef.current
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch(() => undefined)
    }
    if (audio.paused && audio.getAttribute('src')) {
      const playback = audio.play()
      if (playback) void playback.catch(() => undefined)
    }
    playIntentRef.current = true
  }, [])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !currentSong) return
    if (silentHoldRef.current) {
      play()
      return
    }
    if (audio.paused) play()
    else pause()
  }, [currentSong, play, pause])

  const next = useCallback(() => {
    const list = queueRef.current
    if (list.length === 0) return
    const at = indexRef.current
    recordSkip(list[at])
    if (at < list.length - 1) {
      advanceTo(at + 1)
      return
    }
    if (repeatRef.current === 'all') {
      advanceTo(0)
      return
    }
    if (autoDjRef.current && settingsRef.current.autoDjEnabled) {
      void playAutoDj().then((ok) => {
        if (!ok) advanceTo(0)
      })
      return
    }
    if (list.length > 1) {
      advanceTo(0)
      return
    }
    const audio = audioRef.current
    if (audio) audio.currentTime = 0
    setCurrentTime(0)
    setIsPlaying(false)
    setIsBuffering(false)
    playIntentRef.current = false
  }, [advanceTo, playAutoDj, recordSkip])

  const previous = useCallback(() => {
    const audio = audioRef.current
    const list = queueRef.current
    if (!audio || list.length === 0) return
    const currentPos = silentHoldRef.current ? silentPositionRef.current : audio.currentTime
    if (currentPos > 3) {
      restoreHoldRef.current = false
      if (silentHoldRef.current) {
        silentPositionRef.current = 0
        positionRef.current = 0
        listenedRef.current = 0
        lastSecondRef.current = 0
        setCurrentTime(0)
        savePlayback()
        return
      }
      audio.currentTime = 0
      positionRef.current = 0
      listenedRef.current = 0
      lastSecondRef.current = 0
      setCurrentTime(0)
      savePlayback()
      return
    }
    const at = indexRef.current
    if (at === 0 && repeatRef.current !== 'all') {
      restoreHoldRef.current = false
      if (silentHoldRef.current) {
        silentPositionRef.current = 0
        positionRef.current = 0
        listenedRef.current = 0
        lastSecondRef.current = 0
        setCurrentTime(0)
        savePlayback()
        return
      }
      audio.currentTime = 0
      positionRef.current = 0
      listenedRef.current = 0
      lastSecondRef.current = 0
      setCurrentTime(0)
      savePlayback()
      return
    }
    advanceTo((at - 1 + list.length) % list.length)
  }, [advanceTo, savePlayback])

  const seek = useCallback(
    (time: number) => {
      const audio = audioRef.current
      if (!audio || !currentSong) return
      if (silentHoldRef.current) {
        const max = duration > 0 ? duration : (currentSong.duration || silentPositionRef.current || 0)
        const target = Number.isFinite(max) && max > 0 ? Math.min(Math.max(time, 0), max) : Math.max(time, 0)
        silentPositionRef.current = target
        positionRef.current = target
        listenedRef.current = target
        lastSecondRef.current = Math.floor(target)
        setCurrentTime(target)
        savePlayback()
        return
      }
      const max = duration > 0 ? duration : audio.duration
      const target = Number.isFinite(max) ? Math.min(Math.max(time, 0), max) : Math.max(time, 0)
      restoreHoldRef.current = false
      audio.currentTime = target
      positionRef.current = target
      pendingSeekRef.current = audio.readyState < 1 ? target : null
      listenedRef.current = target
      lastSecondRef.current = Math.floor(target)
      fadingOutRef.current = false
      startFade(1, 0)
      setCurrentTime(target)
      savePlayback()
    },
    [currentSong, duration, savePlayback]
  )

  const setVolume = useCallback((value: number) => {
    const clamped = Math.min(Math.max(value, 0), 1)
    setVolumeState(clamped)
    const audio = audioRef.current
    if (audio) audio.volume = clamped
  }, [])

  const setShuffle = useCallback(
    (active: boolean) => {
      if (active === shuffleRef.current) return
      if (!active) {
        setShuffleActive(false)
        return
      }
      const list = queueRef.current
      if (list.length === 0) return
      const at = indexRef.current
      const current = list[at]
      const rest = list.filter((_, position) => position !== at)
      const nextQueue = [current, ...shuffleArray(rest)]
      setQueue(nextQueue)
      setIndex(0)
      setShuffleActive(true)
    },
    [setIndex, setQueue]
  )

  const toggleShuffle = useCallback(() => {
    if (queueRef.current.length === 0) return
    setShuffle(!shuffleRef.current)
  }, [setShuffle])

  const setRepeat = useCallback((mode: RepeatMode) => {
    setRepeatModeState(mode === 'all' || mode === 'one' ? mode : 'off')
  }, [])

  const cycleRepeat = useCallback(() => {
    setRepeatModeState((current) => (current === 'off' ? 'all' : current === 'all' ? 'one' : 'off'))
  }, [])

  const toggleAutoDj = useCallback(() => {
    setAutoDjOn((current) => !current)
  }, [])

  const enqueue = useCallback(
    (songs: Song[], playNext = false) => {
      if (songs.length === 0) return
      const list = queueRef.current
      if (list.length === 0) {
        start(songs, 0)
        return
      }
      if (playNext) {
        const at = indexRef.current
        const nextQueue = [...list.slice(0, at + 1), ...songs, ...list.slice(at + 1)]
        setQueue(nextQueue)
      } else {
        setQueue([...list, ...songs])
      }
    },
    [setQueue, start]
  )

  const playAt = useCallback(
    (queueIndex: number) => {
      const list = queueRef.current
      if (queueIndex < 0 || queueIndex >= list.length) return
      advanceTo(queueIndex)
    },
    [advanceTo]
  )

  const removeFromQueue = useCallback(
    (queueIndex: number) => {
      const list = queueRef.current
      if (queueIndex < 0 || queueIndex >= list.length) return
      const at = indexRef.current
      const nextQueue = list.filter((_, position) => position !== queueIndex)
      if (nextQueue.length === 0) {
        const audio = audioRef.current
        silentHoldRef.current = false
        if (audio) {
          audio.loop = false
          audio.pause()
        }
        audioRef.current?.removeAttribute('data-song-id')
        setQueue([])
        setIndex(0)
        setCurrentTime(0)
        setDuration(0)
        setIsPlaying(false)
        setIsBuffering(false)
        setShuffleActive(false)
        playIntentRef.current = false
        return
      }
      if (queueIndex < at) {
        setQueue(nextQueue)
        setIndex(at - 1)
        return
      }
      if (queueIndex === at) {
        setQueue(nextQueue)
        advanceTo(Math.min(at, nextQueue.length - 1))
        return
      }
      setQueue(nextQueue)
    },
    [advanceTo, setIndex, setQueue]
  )

  const moveInQueue = useCallback(
    (from: number, to: number) => {
      const list = queueRef.current
      if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return
      const nextQueue = [...list]
      const [moved] = nextQueue.splice(from, 1)
      nextQueue.splice(to, 0, moved)
      setQueue(nextQueue)
      const at = indexRef.current
      let newIndex = at
      if (at === from) newIndex = to
      else if (from < at && to >= at) newIndex = at - 1
      else if (from > at && to <= at) newIndex = at + 1
      setIndex(newIndex)
    },
    [setIndex, setQueue]
  )

  const clearQueue = useCallback(() => {
    const audio = audioRef.current
    silentHoldRef.current = false
    if (audio) {
      audio.loop = false
      audio.pause()
      audio.removeAttribute('data-song-id')
    }
    setQueue([])
    setIndex(0)
    setCurrentTime(0)
    setDuration(0)
    setError(null)
    setIsPlaying(false)
    setIsBuffering(false)
    setShuffleActive(false)
    playIntentRef.current = false
  }, [setIndex, setQueue])

  const setSleepTimer = useCallback((option: SleepOption) => {
    if (option === null) {
      setSleepEndAt(null)
      setSleepRemaining(null)
      sleepAtTrackEndRef.current = false
      setSleepAtTrackEnd(false)
      return
    }
    if (option === 'end') {
      setSleepEndAt(null)
      setSleepRemaining(null)
      sleepAtTrackEndRef.current = true
      setSleepAtTrackEnd(true)
      return
    }
    sleepAtTrackEndRef.current = false
    setSleepAtTrackEnd(false)
    const endAt = Date.now() + option * 60_000
    setSleepRemaining(option * 60)
    setSleepEndAt(endAt)
  }, [])

  const syncDuration = (): void => {
    const audio = audioRef.current
    if (!audio || silentHoldRef.current) return
    setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    const pending = pendingSeekRef.current
    if (pending !== null) {
      pendingSeekRef.current = null
      const size = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : pending
      const target = Math.min(pending, Math.max(0, size - 1))
      try {
        audio.currentTime = target
      } catch {
      }
      positionRef.current = target
      listenedRef.current = target
      setCurrentTime(target)
    }
  }

  const events: PlayerEvents = {
    onPlay: () => {
      if (silentHoldRef.current) return
      setIsPlaying(true)
      setError(null)
      applyRate()
    },
    onPause: () => {
      if (silentHoldRef.current) return
      setIsPlaying(false)
      setIsBuffering(false)
      const audio = audioRef.current
      if (audio && !restoreHoldRef.current) {
        positionRef.current = audio.currentTime
        lastSecondRef.current = Math.floor(audio.currentTime || 0)
        setCurrentTime(audio.currentTime)
        savePlayback()
      }
    },
    onTimeUpdate: () => {
      const audio = audioRef.current
      if (!audio || silentHoldRef.current) return
      const time = audio.currentTime
      listenedRef.current = time
      if (!restoreHoldRef.current) positionRef.current = time
      const second = Math.floor(time)
      if (second !== lastSecondRef.current) {
        lastSecondRef.current = second
        setCurrentTime(time)
      }
      if (!audio.paused && Date.now() - lastParkedRef.current >= PLAYBACK_SAVE_INTERVAL_MS) savePlayback()
      const crossfade = settingsRef.current.crossfadeSeconds
      const total = Number.isFinite(audio.duration) ? audio.duration : 0
      if (crossfade > 0 && total > 0 && !audio.paused && !fadingOutRef.current) {
        const rate = Math.max(0.25, audio.playbackRate || 1)
        const remaining = (total - time) / rate
        if (remaining <= crossfade && remaining > 0.05) {
          fadingOutRef.current = true
          startFade(0.0001, remaining)
        }
      }
    },
    onDurationChange: syncDuration,
    onLoadedMetadata: syncDuration,
    onWaiting: () => {
      const audio = audioRef.current
      if (audio && !audio.paused && !silentHoldRef.current) setIsBuffering(true)
    },
    onPlaying: () => {
      if (silentHoldRef.current) return
      setIsPlaying(true)
      setIsBuffering(false)
      setError(null)
      applyRate()
    },
    onCanPlay: () => {
      if (!silentHoldRef.current) setIsBuffering(false)
    },
    onEnded: () => {
      if (silentHoldRef.current) return
      handleEnded()
    },
    onError: () => {
      const audio = audioRef.current
      if (!audio || !audio.dataset.songId || silentHoldRef.current) return
      setError('Could not play this track. Check the server connection.')
      setIsPlaying(false)
      setIsBuffering(false)
      playIntentRef.current = false
    }
  }

  const announcedSongRef = useRef<string | null>(null)
  useEffect(() => {
    if (!settings.screenReader || document.documentElement.classList.contains('is-ios')) return
    if (currentSong && currentSong.id !== announcedSongRef.current) {
      announcedSongRef.current = currentSong.id
      announce(`Now playing: ${currentSong.title} by ${currentSong.artist}`)
    }
  }, [currentSong, settings.screenReader])
  const announcedPlayingRef = useRef(isPlaying)
  useEffect(() => {
    if (announcedPlayingRef.current === isPlaying) return
    announcedPlayingRef.current = isPlaying
    if (document.documentElement.classList.contains('is-ios')) return
    if (settings.screenReader) announce(isPlaying ? 'Playing' : 'Paused')
  }, [isPlaying, settings.screenReader])

  return {
    audioRef,
    events,
    currentSong,
    queue,
    index,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    error,
    shuffleActive,
    autoDjActive: autoDjOn && settings.autoDjEnabled,
    repeatMode,
    sleepRemaining,
    sleepAtTrackEnd,
    analyser,
    statsVersion,
    gemNotice,
    dismissGemNotice: useCallback(() => setGemNotice(null), []),
    catDelivery,
    start,
    startRadio,
    startPodcastEpisode,
    toggle,
    play,
    pause,
    resumeAfterInterruption,
    next,
    previous,
    seek,
    setVolume,
    toggleShuffle,
    setShuffle,
    cycleRepeat,
    setRepeat,
    playIntentRef,
    silentHoldRef,
    toggleAutoDj,
    enqueue,
    removeFromQueue,
    moveInQueue,
    playAt,
    clearQueue,
    setSleepTimer
  }
}
