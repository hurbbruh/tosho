import { app } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import type {
  AppPaths,
  AppSettings,
  InstalledItem,
  LocalPlaylist,
  PlayStats,
  SavePlaylistInput,
  SettingsPatch
} from '../shared/types'
import { isCatPattern, isCatPersonality, randomCatPersonality } from '../shared/cats'
import { BASE_DARK, cleanCatColors, cleanThemeColors, isCatThemeId, isThemeId } from '../shared/themes'

function dataDir(): string {
  return app.getPath('userData')
}

function defaultInstallDir(): string {
  let base = ''
  try {
    base = app.getPath('music')
  } catch {
    base = ''
  }
  if (!base) base = app.getPath('documents')
  return join(base, 'Tosho')
}

function backupDir(): string {
  return join(app.getPath('documents'), 'Tosho', 'Backup')
}

function settingsFile(): string {
  return join(dataDir(), 'settings.json')
}

function playlistsFile(): string {
  return join(dataDir(), 'playlists.json')
}

function playlistCoversMapFile(): string {
  return join(dataDir(), 'playlist-covers.json')
}

function statsFile(): string {
  return join(dataDir(), 'stats.json')
}

function installedFile(): string {
  return join(dataDir(), 'installed.json')
}

function excludedFile(): string {
  return join(dataDir(), 'taste-excluded.json')
}

export function playlistCoversDir(): string {
  return join(dataDir(), 'playlist-covers')
}

const COVER_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif'])

export function resolvePlaylistCoverPath(fileName: string): string | null {
  if (!fileName || fileName !== basename(fileName)) return null
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) return null
  return join(playlistCoversDir(), fileName)
}

const DEFAULT_SETTINGS: AppSettings = {
  walkthroughDone: false,
  consentAcceptedAt: null,
  enableRandomMix: true,
  enableShuffleToggle: true,
  sleepTimerEnabled: true,
  autoDjEnabled: true,
  visualizerEnabled: true,
  visualizerStyle: 'butterchurn',
  playbarPosition: 'bottom',
  playbarStyle: 'classic',
  progressStyle: 'bar',
  blackCatMode: false,
  catPersonality: 'witch',
  catFullControl: false,
  keyboardShortcuts: true,
  screenReader: false,
  reduceMotion: false,
  highContrast: false,
  butterchurnPreset: '',
  themePreset: 'base',
  customTheme: { ...BASE_DARK },
  catTheme: 'follow',
  customCat: { fur: '#1b1329', eyes: '#ffd166', accent: '#ffb454' },
  catPattern: 'stripes',
  flavoredHat: true,
  flavoredCauldron: true,
  calmMotion: true,
  audioPreset: 'flat',
  customEq: { low: 0, mid: 0, high: 0 },
  savedEqPresets: [],
  spatialAudio: false,
  monoAudio: false,
  outputGainDb: 0,
  lyricsEnabled: true,
  lyricsProviders: ['lrclib', 'lyricsovh', 'genius', 'musixmatch', 'azlyrics', 'letras'],
  spotifyClientId: '',
  spotifyClientSecret: '',
  installDir: '',
  backupEnabled: true,
  scrobbleToServer: false,
  playlistPins: [],
  playlistOrder: [],
  crossfadeSeconds: 0,
  playbackSpeed: 1,
  pitchSemitones: 0
}

let settings: AppSettings | null = null
let playlists: LocalPlaylist[] | null = null
let serverCovers: Record<string, string> | null = null
let stats: PlayStats | null = null
let installed: InstalledItem[] | null = null
let excludedIds: string[] | null = null

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as unknown
    if (parsed && typeof parsed === 'object') return parsed as T
  } catch {
  }
  return fallback
}

const writeQueues = new Map<string, Promise<void>>()

function writeJson(file: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value, null, 2)
  const previous = writeQueues.get(file) ?? Promise.resolve()
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      await mkdir(dataDir(), { recursive: true })
      const temp = `${file}.${randomUUID()}.tmp`
      try {
        await writeFile(temp, text, { encoding: 'utf8', mode: 0o600 })
        await rename(temp, file)
      } catch (error) {
        await rm(temp, { force: true }).catch(() => undefined)
        throw error
      }
    })
  writeQueues.set(file, next)
  void next.finally(() => {
    if (writeQueues.get(file) === next) writeQueues.delete(file)
  }).catch(() => undefined)
  return next
}

export function getPaths(): AppPaths {
  return {
    userData: dataDir(),
    installDir: settings?.installDir || defaultInstallDir(),
    backupDir: backupDir(),
    settingsFile: settingsFile(),
    playlistsFile: playlistsFile(),
    statsFile: statsFile()
  }
}

export async function initStore(): Promise<void> {
  const raw = (await readJson<Partial<AppSettings> & { milkdropPreset?: unknown }>(settingsFile(), {})) ?? {}
  settings = { ...DEFAULT_SETTINGS, ...raw }
  let migrated = false
  if (raw.butterchurnPreset === undefined && typeof raw.milkdropPreset === 'string') {
    settings.butterchurnPreset = raw.milkdropPreset.slice(0, 200)
    migrated = true
  }
  delete (settings as unknown as Record<string, unknown>).milkdropPreset
  if ((raw.visualizerStyle as string | undefined) === 'milkdrop') {
    settings.visualizerStyle = 'butterchurn'
    migrated = true
  }
  if (!Array.isArray(settings.lyricsProviders)) settings.lyricsProviders = [...DEFAULT_SETTINGS.lyricsProviders]
  if (!Array.isArray(settings.playlistPins)) settings.playlistPins = []
  if (!Array.isArray(settings.playlistOrder)) settings.playlistOrder = []
  if (!settings.installDir) settings.installDir = defaultInstallDir()
  if (migrated) await writeJson(settingsFile(), settings).catch(() => undefined)
  if (!isCatPersonality(raw.catPersonality)) {
    settings.catPersonality = randomCatPersonality()
    await writeJson(settingsFile(), settings).catch(() => undefined)
  }

  playlists = await readJson<LocalPlaylist[]>(playlistsFile(), [])
  if (!Array.isArray(playlists)) playlists = []
  playlists = playlists.map((item) => ({
    ...item,
    coverArt: typeof item.coverArt === 'string' && item.coverArt ? item.coverArt : null,
    serverId: typeof item.serverId === 'string' && item.serverId ? item.serverId : null
  }))
  const rawCovers = await readJson<Record<string, unknown>>(playlistCoversMapFile(), {})
  serverCovers = {}
  if (rawCovers && typeof rawCovers === 'object' && !Array.isArray(rawCovers)) {
    for (const [id, file] of Object.entries(rawCovers)) {
      if (typeof file === 'string' && file === basename(file) && /^[a-zA-Z0-9._-]+$/.test(file)) {
        serverCovers[id] = file
      }
    }
  }
  stats = await readJson<PlayStats>(statsFile(), {})
  installed = await readJson<InstalledItem[]>(installedFile(), [])
  if (!Array.isArray(installed)) installed = []
  excludedIds = await readJson<string[]>(excludedFile(), [])
  if (!Array.isArray(excludedIds)) excludedIds = []
  excludedIds = excludedIds.filter((item): item is string => typeof item === 'string')
}

export function getSettings(): AppSettings {
  const current = settings ?? DEFAULT_SETTINGS
  return {
    ...current,
    lyricsProviders: [...current.lyricsProviders],
    playlistPins: [...(current.playlistPins ?? [])],
    playlistOrder: [...(current.playlistOrder ?? [])]
  }
}

const SETTING_KEYS: ReadonlyArray<keyof AppSettings> = [
  'walkthroughDone',
  'consentAcceptedAt',
  'enableRandomMix',
  'enableShuffleToggle',
  'sleepTimerEnabled',
  'autoDjEnabled',
  'visualizerEnabled',
  'visualizerStyle',
  'playbarPosition',
  'playbarStyle',
  'progressStyle',
  'blackCatMode',
  'catPersonality',
  'catFullControl',
  'keyboardShortcuts',
  'screenReader',
  'reduceMotion',
  'highContrast',
  'butterchurnPreset',
  'themePreset',
  'customTheme',
  'catTheme',
  'customCat',
  'catPattern',
  'flavoredHat',
  'flavoredCauldron',
  'calmMotion',
  'audioPreset',
  'customEq',
  'savedEqPresets',
  'spatialAudio',
  'monoAudio',
  'outputGainDb',
  'lyricsEnabled',
  'lyricsProviders',
  'spotifyClientId',
  'spotifyClientSecret',
  'installDir',
  'backupEnabled',
  'scrobbleToServer',
  'playlistPins',
  'playlistOrder',
  'crossfadeSeconds',
  'playbackSpeed',
  'pitchSemitones'
]

const VISUALIZER_STYLES = ['bars', 'wave', 'mirror', 'radial', 'dots', 'rings', 'orbit', 'butterchurn']
const PLAYBAR_POSITIONS = ['bottom', 'top', 'left', 'right']
const PLAYBAR_STYLES = ['classic', 'potions', 'moonlit', 'blood', 'spellbook']
const PROGRESS_STYLES = ['bar', 'candle', 'brew', 'moon', 'wand', 'ember', 'spider', 'crystal']
const AUDIO_PRESETS = ['flat', 'bass', 'vocal', 'rock', 'electronic', 'spatial']
const BOOLEAN_KEYS: ReadonlyArray<keyof AppSettings> = [
  'walkthroughDone',
  'enableRandomMix',
  'enableShuffleToggle',
  'sleepTimerEnabled',
  'autoDjEnabled',
  'visualizerEnabled',
  'blackCatMode',
  'catFullControl',
  'keyboardShortcuts',
  'screenReader',
  'reduceMotion',
  'highContrast',
  'flavoredHat',
  'flavoredCauldron',
  'calmMotion',
  'spatialAudio',
  'monoAudio',
  'lyricsEnabled',
  'backupEnabled',
  'scrobbleToServer'
]

function cleanBand(value: unknown): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.max(-12, Math.min(12, Math.round(number)))
}

function cleanSavedEqPresets(value: unknown): Array<{ id: string; name: string; low: number; mid: number; high: number }> {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: Array<{ id: string; name: string; low: number; mid: number; high: number }> = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 60) : ''
    if (!id || seen.has(id)) continue
    seen.add(id)
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : ''
    out.push({
      id,
      name: name || 'My preset',
      low: cleanBand(raw.low),
      mid: cleanBand(raw.mid),
      high: cleanBand(raw.high)
    })
    if (out.length >= 40) break
  }
  return out
}

function cleanPlaylistKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const key = item.trim().slice(0, 200)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(key)
    if (out.length >= 1000) break
  }
  return out
}

function cleanSettingsPatch(patch: SettingsPatch): SettingsPatch {
  const source = patch as Record<string, unknown>
  const clean: Record<string, unknown> = {}
  for (const key of SETTING_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue
    const value = source[key]
    if (value === undefined) continue
    clean[key] = value
  }
  for (const key of BOOLEAN_KEYS) {
    if (key in clean) clean[key] = Boolean(clean[key])
  }
  if (typeof clean.visualizerStyle === 'string' && !VISUALIZER_STYLES.includes(clean.visualizerStyle)) {
    clean.visualizerStyle = 'bars'
  }
  if (typeof clean.playbarPosition === 'string' && !PLAYBAR_POSITIONS.includes(clean.playbarPosition)) {
    clean.playbarPosition = 'bottom'
  }
  if (typeof clean.progressStyle === 'string' && !PROGRESS_STYLES.includes(clean.progressStyle)) {
    clean.progressStyle = 'bar'
  }
  if (typeof clean.playbarStyle === 'string' && !PLAYBAR_STYLES.includes(clean.playbarStyle)) {
    clean.playbarStyle = 'classic'
  }
  if (typeof clean.catPersonality === 'string' && clean.catPersonality !== 'random' && !isCatPersonality(clean.catPersonality)) {
    clean.catPersonality = randomCatPersonality()
  }
  if (
    typeof clean.audioPreset === 'string' &&
    !AUDIO_PRESETS.includes(clean.audioPreset) &&
    clean.audioPreset !== 'custom' &&
    !clean.audioPreset.startsWith('saved:')
  ) {
    clean.audioPreset = 'flat'
  }
  if ('customEq' in clean) {
    const raw = (clean.customEq && typeof clean.customEq === 'object' ? clean.customEq : {}) as Record<string, unknown>
    clean.customEq = { low: cleanBand(raw.low), mid: cleanBand(raw.mid), high: cleanBand(raw.high) }
  }
  if ('savedEqPresets' in clean) {
    clean.savedEqPresets = cleanSavedEqPresets(clean.savedEqPresets)
  }
  if ('playlistPins' in clean) {
    clean.playlistPins = cleanPlaylistKeys(clean.playlistPins)
  }
  if ('playlistOrder' in clean) {
    clean.playlistOrder = cleanPlaylistKeys(clean.playlistOrder)
  }
  if ('crossfadeSeconds' in clean) {
    const value = typeof clean.crossfadeSeconds === 'number' && Number.isFinite(clean.crossfadeSeconds) ? clean.crossfadeSeconds : 0
    clean.crossfadeSeconds = Math.max(0, Math.min(12, Math.round(value * 2) / 2))
  }
  if ('playbackSpeed' in clean) {
    const value = typeof clean.playbackSpeed === 'number' && Number.isFinite(clean.playbackSpeed) ? clean.playbackSpeed : 1
    clean.playbackSpeed = Math.max(0.5, Math.min(2, Math.round(value * 20) / 20))
  }
  if ('pitchSemitones' in clean) {
    const value = typeof clean.pitchSemitones === 'number' && Number.isFinite(clean.pitchSemitones) ? clean.pitchSemitones : 0
    clean.pitchSemitones = Math.max(-12, Math.min(12, Math.round(value)))
  }
  if ('outputGainDb' in clean) {
    const value = typeof clean.outputGainDb === 'number' && Number.isFinite(clean.outputGainDb) ? clean.outputGainDb : 0
    clean.outputGainDb = Math.max(-40, Math.min(12, Math.round(value)))
  }
  if ('consentAcceptedAt' in clean) {
    clean.consentAcceptedAt = typeof clean.consentAcceptedAt === 'string' ? clean.consentAcceptedAt : null
  }
  if (Array.isArray(clean.lyricsProviders)) {
    clean.lyricsProviders = clean.lyricsProviders.filter((item): item is string => typeof item === 'string').slice(0, 12)
  }
  if ('butterchurnPreset' in clean) {
    clean.butterchurnPreset = typeof clean.butterchurnPreset === 'string' ? clean.butterchurnPreset.slice(0, 200) : ''
  }
  if ('themePreset' in clean) {
    clean.themePreset = isThemeId(clean.themePreset) ? clean.themePreset : 'base'
  }
  if ('customTheme' in clean) {
    clean.customTheme = cleanThemeColors(clean.customTheme, BASE_DARK)
  }
  if ('catTheme' in clean) {
    clean.catTheme = isCatThemeId(clean.catTheme) ? clean.catTheme : 'follow'
  }
  if ('customCat' in clean) {
    clean.customCat = cleanCatColors(clean.customCat)
  }
  if ('catPattern' in clean) {
    clean.catPattern = isCatPattern(clean.catPattern) ? clean.catPattern : 'stripes'
  }
  for (const key of ['spotifyClientId', 'spotifyClientSecret', 'installDir'] as const) {
    if (key in clean) clean[key] = typeof clean[key] === 'string' ? (clean[key] as string).slice(0, 500) : ''
  }
  return clean as SettingsPatch
}

export async function saveSettings(patch: SettingsPatch): Promise<AppSettings> {
  const current = settings ?? { ...DEFAULT_SETTINGS, installDir: defaultInstallDir() }
  const next: AppSettings = { ...current, ...cleanSettingsPatch(patch) }
  if (typeof next.installDir !== 'string' || !next.installDir.trim()) next.installDir = defaultInstallDir()
  if (!Array.isArray(next.lyricsProviders)) next.lyricsProviders = [...DEFAULT_SETTINGS.lyricsProviders]
  if (!Array.isArray(next.playlistPins)) next.playlistPins = [...current.playlistPins]
  if (!Array.isArray(next.playlistOrder)) next.playlistOrder = [...current.playlistOrder]
  settings = next
  await writeJson(settingsFile(), settings)
  if (settings.backupEnabled) await backupNow().catch(() => undefined)
  return getSettings()
}

export async function backupNow(): Promise<string> {
  const target = backupDir()
  await mkdir(target, { recursive: true })
  await mkdir(dataDir(), { recursive: true })
  const files = [
    settingsFile(),
    playlistsFile(),
    playlistCoversMapFile(),
    join(dataDir(), 'podcasts.json'),
    statsFile(),
    installedFile(),
    excludedFile()
  ]
  for (const file of files) {
    await copyFile(file, join(target, file.split(/[\\/]/).pop() as string)).catch(() => undefined)
  }
  try {
    const covers = playlistCoversDir()
    const entries = await readdir(covers)
    if (entries.length > 0) {
      await mkdir(join(target, 'playlist-covers'), { recursive: true })
      for (const entry of entries) {
        await copyFile(join(covers, entry), join(target, 'playlist-covers', entry)).catch(() => undefined)
      }
    }
  } catch {
  }
  return target
}

export function getLocalPlaylists(): LocalPlaylist[] {
  return [...(playlists ?? [])]
}

export async function saveLocalPlaylist(input: SavePlaylistInput): Promise<LocalPlaylist> {
  if (!playlists) playlists = []
  const now = Date.now()
  const existing = input.id ? playlists.find((item) => item.id === input.id) : undefined
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : ''
  const description = typeof input.description === 'string' ? input.description.trim().slice(0, 300) : (existing?.description ?? '')
  const playlist: LocalPlaylist = {
    id: existing?.id ?? `local-${randomUUID()}`,
    name: name || 'Untitled playlist',
    description,
    kind: input.kind,
    songs: input.kind === 'smart' ? [] : (input.songs ?? existing?.songs ?? []).slice(0, 5000),
    rules: input.kind === 'smart' ? (input.rules ?? existing?.rules ?? []).slice(0, 30) : [],
    match: input.match ?? existing?.match ?? 'all',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    source: input.source !== undefined ? input.source : (existing?.source ?? null),
    coverArt: existing?.coverArt ?? null,
    serverId: existing?.serverId ?? null
  }
  if (existing) {
    playlists = playlists.map((item) => (item.id === playlist.id ? playlist : item))
  } else {
    playlists = [...playlists, playlist]
  }
  await writeJson(playlistsFile(), playlists)
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
  return playlist
}

export async function setLocalPlaylistServerId(id: string, serverId: string | null): Promise<LocalPlaylist | null> {
  const existing = (playlists ?? []).find((item) => item.id === id)
  if (!existing) return null
  const updated: LocalPlaylist = { ...existing, serverId }
  playlists = (playlists ?? []).map((item) => (item.id === id ? updated : item))
  await writeJson(playlistsFile(), playlists)
  return updated
}

export async function deleteLocalPlaylist(id: string): Promise<void> {
  const existing = (playlists ?? []).find((item) => item.id === id)
  playlists = (playlists ?? []).filter((item) => item.id !== id)
  await writeJson(playlistsFile(), playlists)
  if (existing?.coverArt) {
    await rm(join(playlistCoversDir(), basename(existing.coverArt)), { force: true }).catch(() => undefined)
  }
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
}

export async function setPlaylistCover(playlistId: string, sourcePath: string): Promise<LocalPlaylist> {
  if (!playlists) playlists = []
  const existing = playlists.find((item) => item.id === playlistId)
  if (!existing) throw new Error('This playlist was not found.')
  const ext = extname(sourcePath).toLowerCase()
  if (!COVER_EXTENSIONS.has(ext)) {
    throw new Error('Choose a PNG, JPG, WEBP, GIF, BMP or AVIF image.')
  }
  const dir = playlistCoversDir()
  await mkdir(dir, { recursive: true })
  const fileName = `${playlistId}${ext}`
  await copyFile(sourcePath, join(dir, fileName))
  if (existing.coverArt && existing.coverArt !== fileName) {
    await rm(join(dir, basename(existing.coverArt)), { force: true }).catch(() => undefined)
  }
  const updated: LocalPlaylist = { ...existing, coverArt: fileName, updatedAt: Date.now() }
  playlists = playlists.map((item) => (item.id === playlistId ? updated : item))
  await writeJson(playlistsFile(), playlists)
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
  return updated
}

export async function clearPlaylistCover(playlistId: string): Promise<LocalPlaylist> {
  if (!playlists) playlists = []
  const existing = playlists.find((item) => item.id === playlistId)
  if (!existing) throw new Error('This playlist was not found.')
  if (existing.coverArt) {
    await rm(join(playlistCoversDir(), basename(existing.coverArt)), { force: true }).catch(() => undefined)
  }
  const updated: LocalPlaylist = { ...existing, coverArt: null, updatedAt: Date.now() }
  playlists = playlists.map((item) => (item.id === playlistId ? updated : item))
  await writeJson(playlistsFile(), playlists)
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
  return updated
}

export function getServerPlaylistCovers(): Record<string, string> {
  return { ...(serverCovers ?? {}) }
}

export async function setServerPlaylistCover(playlistId: string, sourcePath: string): Promise<Record<string, string>> {
  if (!serverCovers) serverCovers = {}
  const ext = extname(sourcePath).toLowerCase()
  if (!COVER_EXTENSIONS.has(ext)) {
    throw new Error('Choose a PNG, JPG, WEBP, GIF, BMP or AVIF image.')
  }
  const dir = playlistCoversDir()
  await mkdir(dir, { recursive: true })
  const name = `server-${createHash('sha256').update(playlistId).digest('hex').slice(0, 24)}${ext}`
  await copyFile(sourcePath, join(dir, name))
  const old = serverCovers[playlistId]
  if (old && old !== name) {
    await rm(join(dir, basename(old)), { force: true }).catch(() => undefined)
  }
  serverCovers = { ...serverCovers, [playlistId]: name }
  await writeJson(playlistCoversMapFile(), serverCovers)
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
  return getServerPlaylistCovers()
}

export async function clearServerPlaylistCover(playlistId: string): Promise<Record<string, string>> {
  if (!serverCovers) serverCovers = {}
  const old = serverCovers[playlistId]
  if (!old) return getServerPlaylistCovers()
  const next = { ...serverCovers }
  delete next[playlistId]
  serverCovers = next
  await writeJson(playlistCoversMapFile(), serverCovers)
  await rm(join(playlistCoversDir(), basename(old)), { force: true }).catch(() => undefined)
  if (settings?.backupEnabled) await backupNow().catch(() => undefined)
  return getServerPlaylistCovers()
}

export function getStats(): PlayStats {
  return { ...(stats ?? {}) }
}

interface StatBase {
  plays: number
  skips: number
  earlySkips: number
  loops: number
  completions: number
  lastPlayedAt: number | null
}

function statFor(songId: string): StatBase {
  const current = stats?.[songId]
  return {
    plays: current?.plays ?? 0,
    skips: current?.skips ?? 0,
    earlySkips: current?.earlySkips ?? 0,
    loops: current?.loops ?? 0,
    completions: current?.completions ?? 0,
    lastPlayedAt: current?.lastPlayedAt ?? null
  }
}

async function persistStats(): Promise<void> {
  await writeJson(statsFile(), stats ?? {})
}

function scoreFor(base: StatBase): number {
  return (
    base.plays +
    base.completions * 1.2 +
    base.loops * 1.5 -
    base.skips * 1.2 -
    base.earlySkips * 3
  )
}

export async function recordPlay(songId: string, completed: boolean): Promise<void> {
  if (!songId) return
  if (!stats) stats = {}
  const base = statFor(songId)
  const next: StatBase = {
    ...base,
    plays: base.plays + 1,
    completions: base.completions + (completed ? 1 : 0),
    lastPlayedAt: Date.now()
  }
  stats[songId] = { ...next, score: scoreFor(next) }
  await persistStats()
}

export async function recordSkip(songId: string, early = false): Promise<void> {
  if (!songId) return
  if (!stats) stats = {}
  const base = statFor(songId)
  const next: StatBase = {
    ...base,
    skips: base.skips + 1,
    earlySkips: base.earlySkips + (early ? 1 : 0)
  }
  stats[songId] = { ...next, score: scoreFor(next) }
  await persistStats()
}

export async function recordLoop(songId: string): Promise<void> {
  if (!songId) return
  if (!stats) stats = {}
  const base = statFor(songId)
  const next: StatBase = { ...base, loops: base.loops + 1 }
  stats[songId] = { ...next, score: scoreFor(next) }
  await persistStats()
}

export function getInstalled(): InstalledItem[] {
  return [...(installed ?? [])]
}

export function findInstalled(songId: string): InstalledItem | null {
  return (installed ?? []).find((item) => item.songId === songId) ?? null
}

export function getTasteExcluded(): string[] {
  return [...(excludedIds ?? [])]
}

export async function setTasteExcluded(songId: string, excluded: boolean): Promise<string[]> {
  if (!songId) return getTasteExcluded()
  const current = new Set(excludedIds ?? [])
  if (excluded) current.add(songId)
  else current.delete(songId)
  excludedIds = [...current]
  await writeJson(excludedFile(), excludedIds)
  return getTasteExcluded()
}

export async function addInstalled(items: InstalledItem[]): Promise<void> {
  if (!installed) installed = []
  const byId = new Map(installed.map((item) => [item.songId, item]))
  for (const item of items) byId.set(item.songId, item)
  installed = [...byId.values()]
  await writeJson(installedFile(), installed)
}

export async function removeInstalled(songIds: string[]): Promise<InstalledItem[]> {
  if (!installed) installed = []
  const remove = new Set(songIds)
  const removed = installed.filter((item) => remove.has(item.songId))
  installed = installed.filter((item) => !remove.has(item.songId))
  await writeJson(installedFile(), installed)
  await Promise.all(removed.map((item) => rm(item.path, { force: true }).catch(() => undefined)))
  return removed
}

export async function resetLocalData(): Promise<void> {
  playlists = []
  serverCovers = {}
  stats = {}
  installed = []
  settings = { ...DEFAULT_SETTINGS, installDir: defaultInstallDir() }
  excludedIds = []
  await Promise.all([
    rm(playlistsFile(), { force: true }).catch(() => undefined),
    rm(playlistCoversMapFile(), { force: true }).catch(() => undefined),
    rm(statsFile(), { force: true }).catch(() => undefined),
    rm(installedFile(), { force: true }).catch(() => undefined),
    rm(excludedFile(), { force: true }).catch(() => undefined),
    rm(playlistCoversDir(), { recursive: true, force: true }).catch(() => undefined),
    rm(join(dataDir(), 'podcasts.json'), { force: true }).catch(() => undefined),
    rm(settingsFile(), { force: true }).catch(() => undefined),
    rm(join(dataDir(), 'session.json'), { force: true }).catch(() => undefined)
  ])
}
