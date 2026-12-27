import type {
  Album,
  AlbumDetail,
  AlbumListType,
  AppPaths,
  AppSettings,
  Artist,
  ArtistDetail,
  ArtistProfile,
  CastCommand,
  CastConnectInfo,
  CastDevice,
  CastInfo,
  CastOutput,
  CastOutputKind,
  CastState,
  FolderEntry,
  FolderListing,
  Genre,
  GenreProgress,
  ImportResult,
  InstallProgress,
  InstallResult,
  InstalledItem,
  LocalPlaylist,
  LoginInput,
  LyricResult,
  MiniCommand,
  MiniPlayerState,
  PlayStats,
  PlaylistDetail,
  PlaylistSummary,
  Podcast,
  PodcastEpisodePatch,
  RadioStation,
  SavePlaylistInput,
  SearchResults,
  Session,
  SettingsPatch,
  Song,
  SongInfo,
  StarInput,
  Starred,
  ThumbarState,
  ToshoApi
} from '../../../shared/types'
import {
  BASE_DARK,
  cleanCatColors,
  cleanThemeColors,
  isCatThemeId,
  isThemeId
} from '../../../shared/themes'
import { isCatPattern, isCatPersonality, randomCatPersonality } from '../../../shared/cats'
import { md5Hex } from './md5'
import { setMediaUrlBuilder } from '../format'
import { fetchLyrics } from '../../../shared/lyrics'
import { fetchFeedText, mergeEpisodes, parseFeed, podcastIdFor } from '../../../shared/podcastFeed'
import { matchLibraryTracks, parseCsvTracks, parseTrackList, scoreSearchCandidate } from '../../../shared/imports'
import { deezerGenreForSong, itunesGenresForArtist, normalizeTitle } from '../../../shared/genreLookup'
import { SONG_INFO_MISS, lookupSongInfo } from '../../../shared/songInfoLookup'
import { composeArtistProfile, fetchSpotifyArtist, fetchWikipediaArtistSummary } from '../../../shared/artistInfo'
import {
  clearOfflineSongs,
  hydrateOfflineUrls,
  listOfflineSongs,
  offlineAssetTexts,
  offlineAssetUrls,
  offlineUrls,
  putOfflineAsset,
  putOfflineAudio,
  putOfflineSongMeta,
  removeOfflineAssets,
  removeOfflineSongs
} from './offline'

const API_VERSION = '1.16.1'
const CLIENT_NAME = 'Tosho'
const REQUEST_TIMEOUT_MS = 15_000
const ALBUM_PAGE_SIZE = 500
const LIBRARY_CACHE_MS = 60_000

const ALBUM_LIST_TYPES: ReadonlySet<string> = new Set<AlbumListType>([
  'newest',
  'recent',
  'frequent',
  'random',
  'starred',
  'alphabeticalByName',
  'alphabeticalByArtist'
])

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


const PREFIX = 'tosho.'

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (parsed !== null && typeof parsed === 'object') return parsed as T
    }
  } catch {
  }
  return fallback
}

function writeStore(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}


interface InternalSession {
  serverUrl: string
  username: string
  password: string
  salt: string
  token: string
}

function newSalt(): string {
  const saltBytes = new Uint8Array(8)
  crypto.getRandomValues(saltBytes)
  return Array.from(saltBytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function makeSession(serverUrl: string, username: string, password: string): InternalSession {
  const salt = newSalt()
  return { serverUrl, username, password, salt, token: md5Hex(`${password}${salt}`) }
}

type ParamValue = string | number | boolean | undefined | string[]

function normalizeServerUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('Enter your Navidrome server address.')
  let parsed: URL
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`)
  } catch {
    throw new Error('That server address is not valid. Try something like http://localhost:4533.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('The server address must start with http:// or https://.')
  }
  if (!parsed.hostname) {
    throw new Error('That server address is not valid. Try something like http://localhost:4533.')
  }
  parsed.username = ''
  parsed.password = ''
  parsed.search = ''
  parsed.hash = ''
  const pathPrefix = parsed.pathname.replace(/\/+$/, '')
  return `${parsed.origin}${pathPrefix}`
}

let session: InternalSession | null = null
try {
  const saved = readStore<InternalSession | null>('session', null)
  if (saved && saved.serverUrl && saved.username && saved.password) {
    session = makeSession(normalizeServerUrl(saved.serverUrl), saved.username, saved.password)
  }
} catch {
  session = null
}

function requireSession(): InternalSession {
  if (!session) throw new Error('You are signed out. Sign in again to continue.')
  return session
}

function buildApiUrl(method: string, params: Record<string, ParamValue>, current: InternalSession): string {
  const url = new URL(`${current.serverUrl}/rest/${method}.view`)
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const entry of value) url.searchParams.append(key, entry)
    } else {
      url.searchParams.set(key, String(value))
    }
  }
  url.searchParams.set('u', current.username)
  url.searchParams.set('t', current.token)
  url.searchParams.set('s', current.salt)
  url.searchParams.set('v', API_VERSION)
  url.searchParams.set('c', CLIENT_NAME)
  url.searchParams.set('f', 'json')
  return url.toString()
}

interface RawSong {
  id?: string
  title?: string
  album?: string
  albumId?: string
  artist?: string
  artistId?: string
  coverArt?: string
  track?: number
  duration?: number
  year?: number
  genre?: string
  starred?: string
}
interface RawAlbum {
  id?: string
  name?: string
  artist?: string
  artistId?: string
  coverArt?: string
  songCount?: number
  duration?: number
  year?: number
  genre?: string
  starred?: string
}
interface RawArtist {
  id?: string
  name?: string
  coverArt?: string
  albumCount?: number
  starred?: string
  album?: RawAlbum[]
}
interface RawGenre {
  value?: string
  songCount?: number
  albumCount?: number
}
interface RawRadio {
  id?: string
  name?: string
  streamUrl?: string
  homePageUrl?: string
}
interface RawFolder {
  id?: string
  isDir?: boolean
  title?: string
  artist?: string
  album?: string
  coverArt?: string
  songCount?: number
  year?: number
  duration?: number
}
interface RawPlaylist {
  id?: string
  name?: string
  comment?: string
  owner?: string
  public?: boolean
  songCount?: number
  duration?: number
  coverArt?: string
  entry?: RawSong[]
}
interface SubsonicResponse {
  status?: string
  error?: { code?: number; message?: string }
  albumList2?: { album?: RawAlbum[] }
  artists?: { index?: Array<{ artist?: RawArtist[] }> }
  artist?: RawArtist
  album?: RawAlbum & { song?: RawSong[] }
  searchResult3?: { song?: RawSong[]; album?: RawAlbum[]; artist?: RawArtist[] }
  randomSongs?: { song?: RawSong[] }
  songsByGenre?: { song?: RawSong[] }
  genres?: { genre?: RawGenre[] }
  starred2?: { song?: RawSong[]; album?: RawAlbum[]; artist?: RawArtist[] }
  internetRadioStations?: { internetRadioStation?: RawRadio[] }
  indexes?: { child?: RawFolder[] }
  directory?: { id?: string; name?: string; child?: RawFolder[] }
  playlists?: { playlist?: RawPlaylist[] }
  playlist?: RawPlaylist
  artistInfo2?: {
    biography?: string
    largeImageUrl?: string
    mediumImageUrl?: string
    smallImageUrl?: string
    externalUrl?: string
  }
}

function describeApiError(error: SubsonicResponse['error']): string {
  switch (error?.code) {
    case 40:
      return 'Wrong username or password.'
    case 41:
      return 'This server does not support token login.'
    case 50:
      return 'This account is not allowed to use the API.'
    case 70:
      return 'The requested item was not found on the server.'
    default:
      return error?.message?.trim() || 'The server refused the request.'
  }
}

async function request<T extends SubsonicResponse>(
  method: string,
  params: Record<string, ParamValue>
): Promise<T> {
  const url = buildApiUrl(method, params, requireSession())
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal })
  } catch {
    throw new Error('Cannot reach the server. Check the server URL and that Navidrome is running.')
  } finally {
    clearTimeout(timer)
  }
  if (!response.ok) {
    throw new Error(`The server answered with HTTP ${response.status}. Check the server URL.`)
  }
  let envelope: { 'subsonic-response'?: SubsonicResponse }
  try {
    envelope = (await response.json()) as { 'subsonic-response'?: SubsonicResponse }
  } catch {
    throw new Error('The server did not return a Navidrome API response. Check the server URL.')
  }
  const body = envelope['subsonic-response']
  if (!body) throw new Error('The server did not return a Navidrome API response. Check the server URL.')
  if (body.status !== 'ok') throw new Error(describeApiError(body.error))
  return body as T
}


function toAlbum(raw: RawAlbum): Album {
  return {
    id: String(raw.id ?? ''),
    name: raw.name?.trim() || 'Untitled album',
    artist: raw.artist?.trim() || 'Unknown artist',
    artistId: raw.artistId ?? null,
    coverArt: raw.coverArt ?? null,
    songCount: raw.songCount ?? 0,
    duration: raw.duration ?? 0,
    year: raw.year ?? null,
    genre: raw.genre ?? null,
    starred: Boolean(raw.starred)
  }
}

function toSong(raw: RawSong): Song {
  return {
    id: String(raw.id ?? ''),
    title: raw.title?.trim() || 'Untitled track',
    album: raw.album?.trim() || '',
    albumId: raw.albumId ?? null,
    artist: raw.artist?.trim() || 'Unknown artist',
    artistId: raw.artistId ?? null,
    coverArt: raw.coverArt ?? null,
    track: raw.track ?? null,
    duration: raw.duration ?? 0,
    year: raw.year ?? null,
    genre: raw.genre ?? null,
    starred: Boolean(raw.starred)
  }
}

function toArtist(raw: RawArtist): Artist {
  return {
    id: String(raw.id ?? ''),
    name: raw.name?.trim() || 'Unknown artist',
    coverArt: raw.coverArt ?? null,
    albumCount: raw.albumCount ?? raw.album?.length ?? 0,
    starred: Boolean(raw.starred)
  }
}

function toFolderEntry(raw: RawFolder): FolderEntry {
  return {
    id: String(raw.id ?? ''),
    title: raw.title?.trim() || raw.album?.trim() || 'Untitled',
    isDir: Boolean(raw.isDir),
    coverArt: raw.coverArt ?? null,
    artist: raw.artist?.trim() || null,
    album: raw.album?.trim() || null,
    songCount: raw.songCount ?? 0,
    year: raw.year ?? null,
    duration: raw.duration ?? 0
  }
}

function toPlaylistSummary(raw: RawPlaylist): PlaylistSummary {
  return {
    id: String(raw.id ?? ''),
    name: raw.name?.trim() || 'Untitled playlist',
    songCount: raw.songCount ?? raw.entry?.length ?? 0,
    duration: raw.duration ?? 0,
    public: Boolean(raw.public),
    owner: raw.owner?.trim() || '',
    coverArt: raw.coverArt ?? null,
    comment: raw.comment?.trim() || ''
  }
}


let settings: AppSettings | null = null

function loadSettings(): AppSettings {
  if (!settings) {
    const raw = readStore<Partial<AppSettings>>('settings', {})
    settings = { ...DEFAULT_SETTINGS, ...raw }
    if (!Array.isArray(settings.lyricsProviders)) settings.lyricsProviders = [...DEFAULT_SETTINGS.lyricsProviders]
    if (!Array.isArray(settings.playlistPins)) settings.playlistPins = []
    if (!Array.isArray(settings.playlistOrder)) settings.playlistOrder = []
    if (!isCatPersonality(settings.catPersonality)) settings.catPersonality = randomCatPersonality()
  }
  return settings
}

function currentSettings(): AppSettings {
  const value = loadSettings()
  return {
    ...value,
    lyricsProviders: [...value.lyricsProviders],
    playlistPins: [...(value.playlistPins ?? [])],
    playlistOrder: [...(value.playlistOrder ?? [])]
  }
}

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

function cleanSettingsPatch(patch: SettingsPatch): SettingsPatch {
  const clean: Record<string, unknown> = { ...patch }
  for (const key of BOOLEAN_KEYS) {
    if (key in clean) clean[key] = Boolean(clean[key])
  }
  if (typeof clean.catPersonality === 'string' && clean.catPersonality !== 'random' && !isCatPersonality(clean.catPersonality)) {
    clean.catPersonality = randomCatPersonality()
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
  for (const key of ['playlistPins', 'playlistOrder'] as const) {
    if (key in clean) {
      const list = Array.isArray(clean[key]) ? (clean[key] as unknown[]) : []
      clean[key] = list.filter((item): item is string => typeof item === 'string').slice(0, 2000)
    }
  }
  for (const key of ['spotifyClientId', 'spotifyClientSecret'] as const) {
    if (key in clean) clean[key] = typeof clean[key] === 'string' ? (clean[key] as string).slice(0, 500) : ''
  }
  if ('themePreset' in clean) clean.themePreset = isThemeId(clean.themePreset) ? clean.themePreset : 'base'
  if ('customTheme' in clean) clean.customTheme = cleanThemeColors(clean.customTheme, BASE_DARK)
  if ('catTheme' in clean) clean.catTheme = isCatThemeId(clean.catTheme) ? clean.catTheme : 'follow'
  if ('customCat' in clean) clean.customCat = cleanCatColors(clean.customCat)
  if ('catPattern' in clean) clean.catPattern = isCatPattern(clean.catPattern) ? clean.catPattern : 'stripes'
  if ('consentAcceptedAt' in clean) {
    clean.consentAcceptedAt = typeof clean.consentAcceptedAt === 'string' ? clean.consentAcceptedAt : null
  }
  if ('butterchurnPreset' in clean) {
    clean.butterchurnPreset = typeof clean.butterchurnPreset === 'string' ? clean.butterchurnPreset.slice(0, 200) : ''
  }
  if (Array.isArray(clean.lyricsProviders)) {
    clean.lyricsProviders = clean.lyricsProviders.filter((item): item is string => typeof item === 'string').slice(0, 12)
  }
  return clean as SettingsPatch
}


function readPlaylists(): LocalPlaylist[] {
  const list = readStore<LocalPlaylist[]>('playlists', [])
  return Array.isArray(list) ? list : []
}

function writePlaylists(list: LocalPlaylist[]): void {
  writeStore('playlists', list)
}

function readServerCovers(): Record<string, string> {
  return readStore<Record<string, string>>('serverCovers', {})
}

async function pickImage(): Promise<{ dataUrl: string; ext: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif'
    let done = false
    const finish = (value: { dataUrl: string; ext: string } | null): void => {
      if (done) return
      done = true
      window.removeEventListener('focus', onFocus)
      input.removeEventListener('cancel', onCancel)
      resolve(value)
    }
    const onCancel = (): void => finish(null)
    const onFocus = (): void => {
      window.setTimeout(() => {
        if (done) return
        if (input.files && input.files.length > 0) {
          input.onchange?.(new Event('change'))
          return
        }
        finish(null)
      }, 1500)
    }
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) {
        finish(null)
        return
      }
      const types: Record<string, string> = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/webp': '.webp',
        'image/gif': '.gif',
        'image/bmp': '.bmp',
        'image/avif': '.avif'
      }
      const ext = types[file.type] ?? (file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? '')
      if (!ext) {
        finish(null)
        return
      }
      const reader = new FileReader()
      reader.onload = () => finish({ dataUrl: String(reader.result), ext })
      reader.onerror = () => finish(null)
      reader.readAsDataURL(file)
    }
    input.addEventListener('cancel', onCancel)
    window.addEventListener('focus', onFocus)
    input.click()
  })
}

function saveCoverFile(fileName: string, dataUrl: string): void {
  try {
    localStorage.setItem(`${PREFIX}cover.${fileName}`, dataUrl)
  } catch {
  }
}

function removeCoverFile(fileName: string): void {
  try {
    localStorage.removeItem(`${PREFIX}cover.${fileName}`)
  } catch {
  }
}


interface StatBase {
  plays: number
  skips: number
  earlySkips: number
  loops: number
  completions: number
  lastPlayedAt: number | null
}

function readStats(): PlayStats {
  return readStore<PlayStats>('stats', {})
}

function statFor(stats: PlayStats, songId: string): StatBase {
  const current = stats[songId]
  return {
    plays: current?.plays ?? 0,
    skips: current?.skips ?? 0,
    earlySkips: current?.earlySkips ?? 0,
    loops: current?.loops ?? 0,
    completions: current?.completions ?? 0,
    lastPlayedAt: current?.lastPlayedAt ?? null
  }
}

function scoreFor(base: StatBase): number {
  return base.plays + base.completions * 1.2 + base.loops * 1.5 - base.skips * 1.2 - base.earlySkips * 3
}


function mediaUrl(method: string, params: Record<string, ParamValue>): string {
  if (!session) return ''
  try {
    return buildApiUrl(method, params, session)
  } catch {
    return ''
  }
}

function coverArtUrl(id: string, size: number): string {
  return offlineAssetUrls.get(`cover:${id}`) ?? mediaUrl('getCoverArt', { id, size })
}

function streamUrl(id: string): string {
  return offlineUrls.get(id) ?? mediaUrl('stream', { id })
}

function playlistCoverUrl(fileName: string): string {
  try {
    return localStorage.getItem(`${PREFIX}cover.${fileName}`) ?? ''
  } catch {
    return ''
  }
}

function imageProxyUrl(url: string): string {
  return url
}

function offlineOnly(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function lyricsCacheKey(title: string, artist: string, album: string): string {
  return `lyrics:${(artist || '').trim().toLowerCase()}|${(title || '').trim().toLowerCase()}|${(album || '').trim().toLowerCase()}`
}

function artistCacheKey(id: string, name: string): string {
  const cleanId = (id || '').trim()
  if (cleanId) return `id:${cleanId}`
  return `name:${(name || '').trim().toLowerCase()}`
}

function readCachedText(key: string): string {
  return offlineAssetTexts.get(key) ?? ''
}

function readCachedJson<T>(key: string): T | null {
  const text = readCachedText(key)
  if (!text) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

function writeCachedJson(key: string, value: unknown): void {
  void putOfflineAsset({ key, text: JSON.stringify(value) }).catch(() => undefined)
}


function readGenreCache(): Record<string, string> {
  const value = readStore<Record<string, unknown>>('genres', {})
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const clean: Record<string, string> = Object.create(null) as Record<string, string>
  if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === 'string' && value.trim()) clean[key] = value.trim().slice(0, 80)
    }
  }
  return clean
}

function applyGenreCache(songs: Song[]): Song[] {
  const map = readGenreCache()
  if (Object.keys(map).length === 0) return songs
  let changed = false
  const next = songs.map((song) => {
    if (song.genre && song.genre.trim()) return song
    const found = Object.prototype.hasOwnProperty.call(map, song.id) ? map[song.id] : ''
    if (!found) return song
    changed = true
    return { ...song, genre: found }
  })
  return changed ? next : songs
}

let genreRunning: Promise<GenreProgress> | null = null
let genreRunEpoch = -1
let lastGenreProgress: GenreProgress = { done: 0, total: 0, matched: 0, running: false }
const genreListeners = new Set<(progress: GenreProgress) => void>()

function reportGenre(progress: GenreProgress): void {
  lastGenreProgress = progress
  for (const listener of genreListeners) {
    try {
      listener(progress)
    } catch {
    }
  }
}

let genreEpoch = 0
let offlineGeneration = 0
const retiredUrls: string[] = []

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function searchSongsForImport(query: string): Promise<Song[]> {
  const body = await request('search3', { query, songCount: 8, albumCount: 0, artistCount: 0 })
  return (body.searchResult3?.song ?? []).map(toSong).filter((song) => song.id)
}

type CastNativePlugin = {
  showRoutePicker(): Promise<void>
  hideRoutePicker(): Promise<void>
  getConnectInfo(): Promise<Record<string, unknown>>
  connectCast(options: Record<string, unknown>): Promise<void>
  disconnectCast(): Promise<void>
  syncCast(state: Record<string, unknown>): Promise<void>
  addListener(
    eventName: string,
    listener: (data: Record<string, unknown>) => void
  ): Promise<{ remove: () => Promise<void> }>
}
let castPlugin: CastNativePlugin | null = null

async function getCastPlugin(): Promise<CastNativePlugin> {
  if (!castPlugin) {
    const { registerPlugin } = await import('@capacitor/core')
    castPlugin = registerPlugin<CastNativePlugin>('CastPlugin')
  }
  return castPlugin
}

let castDevice: CastDevice | null = null
let castState: CastState | null = null
let castPushing = false
let castAgain = false
let castListener: { remove: () => Promise<void> } | null = null
const castMimes = new Map<string, string>()

function castInfoSnapshot(): CastInfo {
  return {
    running: castDevice !== null,
    port: 0,
    token: '',
    urls: [],
    airplay: castDevice === null,
    device: castDevice,
    page: false
  }
}

function normalizeOutputKind(value: unknown): CastOutputKind {
  return value === 'bluetooth' ||
    value === 'airplay' ||
    value === 'carplay' ||
    value === 'headphones' ||
    value === 'speaker' ||
    value === 'computer'
    ? value
    : 'other'
}

function streamMimeFor(songId: string): Promise<string> {
  const cached = castMimes.get(songId)
  if (cached) return Promise.resolve(cached)
  const url = mediaUrl('stream', { id: songId })
  if (!url) return Promise.resolve('audio/mpeg')
  const controller = new AbortController()
  return fetch(url, { headers: { Range: 'bytes=0-0' }, signal: controller.signal })
    .then((response) => {
      const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
      const mime = type.startsWith('audio/') ? type : 'audio/mpeg'
      controller.abort()
      castMimes.set(songId, mime)
      return mime
    })
    .catch(() => 'audio/mpeg')
}

async function pushCastState(): Promise<void> {
  if (!castDevice || !castState || castPushing) {
    if (castPushing) castAgain = true
    return
  }
  castPushing = true
  try {
    do {
      castAgain = false
      const state = castState
      const device = castDevice
      if (!state || !device || !state.songId) break
      const songId = state.songId
      const mime = await streamMimeFor(songId)
      if (!castDevice) break
      const plugin = await getCastPlugin()
      await plugin.syncCast({
        songId,
        url: mediaUrl('stream', { id: songId }),
        coverUrl: state.coverArt ? coverArtUrl(state.coverArt, 600) : '',
        contentType: mime,
        title: state.title,
        artist: state.artist,
        album: state.album,
        duration: state.duration,
        isPlaying: state.isPlaying,
        currentTime: state.currentTime
      })
    } while (castAgain)
  } catch {
  } finally {
    castPushing = false
  }
}


function readPodcasts(): Podcast[] {
  const list = readStore<Podcast[]>('podcasts', [])
  return Array.isArray(list)
    ? list.filter((item) => Boolean(item) && typeof item === 'object' && typeof item.id === 'string')
    : []
}

function writePodcasts(list: Podcast[]): void {
  if (!writeStore('podcasts', list)) {
    throw new Error('Could not save the podcast. Phone storage is full.')
  }
}

function trimPodcast(podcast: Podcast): Podcast {
  return {
    ...podcast,
    description: (podcast.description || '').slice(0, 600),
    episodes: (podcast.episodes ?? []).slice(0, 300).map((episode) => ({
      ...episode,
      description: (episode.description || '').slice(0, 600)
    }))
  }
}


const OFFLINE_FOLDER = 'On this iPhone'

function readInstalled(): InstalledItem[] {
  const list = readStore<InstalledItem[]>('installed', [])
  return Array.isArray(list) ? list : []
}

function writeInstalled(list: InstalledItem[]): void {
  writeStore('installed', list)
}

let offlineHydrated: Promise<void> | null = null

function hydrateOffline(): Promise<void> {
  if (!offlineHydrated) {
    const generation = offlineGeneration
    const pending = hydrateOfflineUrls()
      .then((stored) => {
        if (!stored) throw new Error('Offline storage is not ready.')
        if (generation !== offlineGeneration) return
        const previousList = readInstalled()
        const previous = new Map(previousList.map((item) => [item.songId, item]))
        const next: InstalledItem[] = stored.map((record) => {
          const old = previous.get(record.songId)
          return old
            ? { ...old, path: OFFLINE_FOLDER }
            : {
                songId: record.songId,
                title: record.title,
                artist: record.artist,
                path: OFFLINE_FOLDER,
                installedAt: record.installedAt
              }
        })
        writeInstalled(next)
        if (next.length !== previousList.length) {
          window.dispatchEvent(new Event('tosho:installed-changed'))
        }
      })
      .catch((error: unknown) => {
        if (generation === offlineGeneration) offlineHydrated = null
        throw error instanceof Error ? error : new Error('Offline storage is not ready.')
      })
    offlineHydrated = pending
  }
  return offlineHydrated
}

let installJob: { cancelled: boolean; controller: AbortController } | null = null
const installListeners = new Set<(progress: InstallProgress) => void>()

function emitInstall(progress: InstallProgress): void {
  for (const listener of installListeners) listener(progress)
}


let libraryCache: { timestamp: number; songs: Song[] } | null = null

async function cacheSongMetadata(
  song: Song,
  signal?: AbortSignal
): Promise<{ lyricsKey?: string; artistKey?: string }> {
  const result: { lyricsKey?: string; artistKey?: string } = {}
  try {
    if (song.coverArt && !offlineAssetUrls.has(`cover:${song.coverArt}`)) {
      const url = mediaUrl('getCoverArt', { id: song.coverArt, size: 600 })
      if (url) {
        const response = await fetch(url, { signal })
        if (response.ok) {
          const blob = await response.blob()
          if (blob.size > 0) {
            await putOfflineAsset({ key: `cover:${song.coverArt}`, blob, mime: blob.type || 'image/jpeg' })
          }
        }
      }
    }
  } catch {
  }
  const settingsNow = loadSettings()
  if (!song.streamUrl && settingsNow.lyricsEnabled) {
    const key = lyricsCacheKey(song.title, song.artist, song.album)
    result.lyricsKey = key
    if (!offlineAssetTexts.has(key)) {
      try {
        const found = await fetchLyrics({
          title: song.title,
          artist: song.artist,
          album: song.album,
          duration: song.duration || undefined,
          enabled: settingsNow.lyricsProviders
        })
        if (found.length > 0) await putOfflineAsset({ key, text: JSON.stringify(found) })
      } catch {
      }
    }
  }
  if (!song.streamUrl) {
    const key = artistCacheKey(song.artistId ?? '', song.artist)
    result.artistKey = key
    if (!offlineAssetTexts.has(`artist:${key}`)) {
      try {
        const profile = await api.getArtistProfile(song.artistId ?? '', song.artist)
        await putOfflineAsset({ key: `artist:${key}`, text: JSON.stringify(profile) })
        const image = profile.imageUrl
        if (image && /^https?:\/\//i.test(image) && !offlineAssetUrls.has(`artistimg:${key}`)) {
          const response = await fetch(image, { signal })
          if (response.ok) {
            const blob = await response.blob()
            if (blob.size > 0 && (blob.type || '').startsWith('image/')) {
              await putOfflineAsset({ key: `artistimg:${key}`, blob, mime: blob.type })
            }
          }
        }
      } catch {
      }
    }
  }
  return result
}

const api: ToshoApi = {
  getSession: async (): Promise<Session | null> =>
    session ? { serverUrl: session.serverUrl, username: session.username } : null,

  login: async (input: LoginInput): Promise<Session> => {
    const serverUrl = normalizeServerUrl(input.serverUrl)
    const username = input.username.trim()
    if (!username) throw new Error('Enter your Navidrome username.')
    if (!input.password) throw new Error('Enter your Navidrome password.')
    const candidate = makeSession(serverUrl, username, input.password)
    const previous = session
    session = candidate
    try {
      await request('ping', {})
    } catch (error) {
      session = previous
      throw error
    }
    libraryCache = null
    writeStore('session', candidate)
    return { serverUrl, username }
  },

  logout: async (): Promise<void> => {
    session = null
    libraryCache = null
    try {
      localStorage.removeItem(`${PREFIX}session`)
    } catch {
    }
  },

  getAlbums: async (type: AlbumListType): Promise<Album[]> => {
    if (!ALBUM_LIST_TYPES.has(type)) throw new Error('Unknown album list.')
    const cacheKey = `cache:albums:${type}`
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<Album[]>(cacheKey)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getAlbumList2', { type, size: ALBUM_PAGE_SIZE, offset: 0 })
      const list = (body.albumList2?.album ?? []).map(toAlbum).filter((album) => album.id)
      if (list.length > 0) writeCachedJson(cacheKey, list)
      return list
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  getArtists: async (): Promise<Artist[]> => {
    const body = await request('getArtists', {})
    return (body.artists?.index ?? [])
      .flatMap((index) => index.artist ?? [])
      .map(toArtist)
      .filter((artist) => artist.id)
  },

  getArtist: async (id: string): Promise<ArtistDetail> => {
    if (!id) throw new Error('Missing artist id.')
    const cacheKey = `cache:artist:${id}`
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<ArtistDetail>(cacheKey)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getArtist', { id })
      const raw = body.artist
      if (!raw) throw new Error('Artist not found.')
      const albums = (raw.album ?? []).map(toAlbum).filter((album) => album.id)
      const detail = { artist: toArtist({ ...raw, albumCount: raw.albumCount ?? albums.length }), albums }
      writeCachedJson(cacheKey, detail)
      return detail
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  getAlbum: async (id: string): Promise<AlbumDetail> => {
    if (!id) throw new Error('Missing album id.')
    const cacheKey = `cache:album:${id}`
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<AlbumDetail>(cacheKey)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getAlbum', { id })
      const raw = body.album
      if (!raw) throw new Error('Album not found.')
      const album = toAlbum(raw)
      const songs = (raw.song ?? [])
        .map(toSong)
        .filter((song) => song.id)
        .sort((a, b) => (a.track ?? Number.MAX_SAFE_INTEGER) - (b.track ?? Number.MAX_SAFE_INTEGER))
      const detail = { album, songs: applyGenreCache(songs) }
      writeCachedJson(cacheKey, detail)
      return detail
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  getLibrarySongs: async (): Promise<Song[]> => {
    if (libraryCache && Date.now() - libraryCache.timestamp < LIBRARY_CACHE_MS) {
      return applyGenreCache(libraryCache.songs)
    }
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<Song[]>('cache:library')
    if (offlineOnly() && cached && cached.length > 0) {
      libraryCache = { timestamp: Date.now(), songs: cached }
      return applyGenreCache(cached)
    }
    try {
      const body = await request('search3', { query: '', songCount: 5000, albumCount: 0, artistCount: 0 })
      const songs = (body.searchResult3?.song ?? []).map(toSong).filter((song) => song.id)
      if (songs.length > 0) {
        libraryCache = { timestamp: Date.now(), songs }
        writeCachedJson('cache:library', songs)
        return applyGenreCache(songs)
      }
    } catch {
      if (cached && cached.length > 0) {
        libraryCache = { timestamp: Date.now(), songs: cached }
        return applyGenreCache(cached)
      }
    }
    try {
      const fallback = await request('getRandomSongs', { size: 500 })
      const songs = (fallback.randomSongs?.song ?? []).map(toSong).filter((song) => song.id)
      if (songs.length > 0) libraryCache = { timestamp: Date.now(), songs }
      return applyGenreCache(songs)
    } catch (error) {
      if (cached && cached.length > 0) return applyGenreCache(cached)
      throw error
    }
  },

  getGenres: async (): Promise<Genre[]> => {
    const cacheKey = 'cache:genres'
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<Genre[]>(cacheKey)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getGenres', {})
      const list = (body.genres?.genre ?? [])
        .map((genre) => ({
          name: genre.value?.trim() || '',
          songCount: genre.songCount ?? 0,
          albumCount: genre.albumCount ?? 0
        }))
        .filter((genre) => genre.name)
        .sort((a, b) => b.songCount - a.songCount)
      if (list.length > 0) writeCachedJson(cacheKey, list)
      return list
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  getSongsByGenre: async (genre: string): Promise<Song[]> => {
    if (!genre) throw new Error('Missing genre.')
    const body = await request('getSongsByGenre', { genre, count: 500, offset: 0 })
    return (body.songsByGenre?.song ?? []).map(toSong).filter((song) => song.id)
  },

  search: async (query: string): Promise<SearchResults> => {
    const trimmed = query.trim()
    if (!trimmed) return { songs: [], albums: [], artists: [] }
    const body = await request('search3', { query: trimmed, songCount: 60, albumCount: 30, artistCount: 30 })
    const result = body.searchResult3
    return {
      songs: applyGenreCache((result?.song ?? []).map(toSong).filter((song) => song.id)),
      albums: (result?.album ?? []).map(toAlbum).filter((album) => album.id),
      artists: (result?.artist ?? []).map(toArtist).filter((artist) => artist.id)
    }
  },

  getStarred: async (): Promise<Starred> => {
    const cacheKey = 'cache:starred'
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<Starred>(cacheKey)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getStarred2', {})
      const result = {
        songs: applyGenreCache((body.starred2?.song ?? []).map(toSong).filter((song) => song.id)),
        albums: (body.starred2?.album ?? []).map(toAlbum).filter((album) => album.id),
        artists: (body.starred2?.artist ?? []).map(toArtist).filter((artist) => artist.id)
      }
      writeCachedJson(cacheKey, result)
      return result
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  setStar: async (input: StarInput): Promise<void> => {
    const method = input.starred ? 'star' : 'unstar'
    const key = input.kind === 'song' ? 'id' : input.kind === 'album' ? 'albumId' : 'artistId'
    await request(method, { [key]: input.id })
  },

  getTasteExcluded: async (): Promise<string[]> => readStore<string[]>('excluded', []),

  setTasteExcluded: async (songId: string, excluded: boolean): Promise<string[]> => {
    if (!songId) return readStore<string[]>('excluded', [])
    const current = new Set(readStore<string[]>('excluded', []))
    if (excluded) current.add(songId)
    else current.delete(songId)
    const next = [...current]
    writeStore('excluded', next)
    return next
  },

  getArtistProfile: async (id: string, name: string): Promise<ArtistProfile> => {
    const current = loadSettings()
    const trimmedName = (name || '').trim()
    const key = artistCacheKey(id, trimmedName)
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<ArtistProfile>(`artist:${key}`)
    const cachedImage = offlineAssetUrls.get(`artistimg:${key}`)
    if (cached) {
      const profile = cachedImage ? { ...cached, imageUrl: cachedImage } : cached
      if (offlineOnly()) return profile
      return profile
    }
    if (offlineOnly()) {
      return composeArtistProfile({ name: trimmedName, spotify: null, wiki: null, server: null })
    }
    const serverInfo = async (): Promise<{
      biography?: string
      imageUrl?: string | null
      externalUrl?: string | null
    } | null> => {
      if (!id) return null
      try {
        const body = await request('getArtistInfo2', { id })
        const info = body.artistInfo2
        if (!info) return null
        return {
          biography: typeof info.biography === 'string' ? info.biography.trim() : '',
          imageUrl: info.largeImageUrl || info.mediumImageUrl || info.smallImageUrl || null,
          externalUrl: info.externalUrl || null
        }
      } catch {
        return null
      }
    }
    const [spotifyResult, wikiResult, serverResult] = await Promise.allSettled([
      fetchSpotifyArtist(trimmedName, current.spotifyClientId, current.spotifyClientSecret),
      fetchWikipediaArtistSummary(trimmedName),
      serverInfo()
    ])
    const profile = composeArtistProfile({
      name: trimmedName,
      spotify: spotifyResult.status === 'fulfilled' ? spotifyResult.value : null,
      wiki: wikiResult.status === 'fulfilled' ? wikiResult.value : null,
      server: serverResult.status === 'fulfilled' ? serverResult.value : null
    })
    writeCachedJson(`artist:${key}`, profile)
    return cachedImage ? { ...profile, imageUrl: cachedImage } : profile
  },

  getSongInfo: async (title: string, artist: string): Promise<SongInfo> => {
    const cleanTitle = (title || '').trim().slice(0, 200)
    const cleanArtist = (artist || '').trim().slice(0, 200)
    if (!cleanTitle || !cleanArtist) return SONG_INFO_MISS
    const stored = readStore<Record<string, SongInfo>>('songInfo', {})
    const cache: Record<string, SongInfo> =
      stored && typeof stored === 'object' && !Array.isArray(stored) ? { ...stored } : {}
    const key = `${cleanArtist.toLowerCase()}|${cleanTitle.toLowerCase()}`
    const hit = Object.prototype.hasOwnProperty.call(cache, key) ? cache[key] : undefined
    if (hit && typeof hit === 'object' && typeof hit.summary === 'string') {
      return {
        found: Boolean(hit.found) && Boolean(hit.summary.trim()),
        summary: hit.summary.slice(0, 2000),
        source: typeof hit.source === 'string' ? hit.source.slice(0, 60) : '',
        sourceUrl: typeof hit.sourceUrl === 'string' ? hit.sourceUrl : null,
        imageUrl: typeof hit.imageUrl === 'string' ? hit.imageUrl : null
      }
    }
    const result = await lookupSongInfo(cleanTitle, cleanArtist)
    if (result === null) return SONG_INFO_MISS
    cache[key] = result
    const keys = Object.keys(cache)
    if (keys.length > 300) {
      for (const oldKey of keys.slice(0, keys.length - 300)) delete cache[oldKey]
    }
    writeStore('songInfo', cache)
    return result
  },

  openExternal: async (url: string): Promise<void> => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new Error('Only web links can be opened.')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only web links can be opened.')
    }
    const target = parsed.toString()
    try {
      const { Browser } = await import('@capacitor/browser')
      await Browser.open({ url: target })
    } catch {
      window.open(target, '_blank', 'noopener')
    }
  },

  scrobble: async (songId: string): Promise<void> => {
    if (!songId) return
    await request('scrobble', { id: songId, submission: true })
  },

  getRadioStations: async (): Promise<RadioStation[]> => {
    const body = await request('getInternetRadioStations', {})
    return (body.internetRadioStations?.internetRadioStation ?? [])
      .map((station) => ({
        id: String(station.id ?? ''),
        name: station.name?.trim() || 'Radio station',
        streamUrl: station.streamUrl?.trim() || '',
        homePageUrl: station.homePageUrl?.trim() || null
      }))
      .filter((station) => station.id && station.streamUrl)
  },

  getFolders: async (id: string | null): Promise<FolderListing> => {
    if (!id) {
      const body = await request('getIndexes', {})
      return {
        id: null,
        name: 'Folders',
        entries: (body.indexes?.child ?? []).map(toFolderEntry).filter((entry) => entry.id)
      }
    }
    const body = await request('getMusicDirectory', { id })
    return {
      id,
      name: body.directory?.name?.trim() || 'Folder',
      entries: (body.directory?.child ?? []).map(toFolderEntry).filter((entry) => entry.id)
    }
  },

  getPlaylists: async (): Promise<PlaylistSummary[]> => {
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<PlaylistSummary[]>('cache:playlists')
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getPlaylists', {})
      const list = (body.playlists?.playlist ?? []).map(toPlaylistSummary).filter((playlist) => playlist.id)
      writeCachedJson('cache:playlists', list)
      return list
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  getPlaylist: async (id: string): Promise<PlaylistDetail> => {
    if (!id) throw new Error('Missing playlist id.')
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<PlaylistDetail>(`cache:playlist:${id}`)
    if (offlineOnly() && cached) return cached
    try {
      const body = await request('getPlaylist', { id })
      const raw = body.playlist
      if (!raw) throw new Error('Playlist not found.')
      const detail = {
        playlist: toPlaylistSummary(raw),
        songs: applyGenreCache((raw.entry ?? []).map(toSong).filter((song) => song.id))
      }
      writeCachedJson(`cache:playlist:${id}`, detail)
      return detail
    } catch (error) {
      if (cached) return cached
      throw error
    }
  },

  deleteServerPlaylist: async (id: string): Promise<void> => {
    if (!id) throw new Error('Missing playlist id.')
    await request('deletePlaylist', { id })
  },

  reorderServerPlaylist: async (id: string, songIds: string[]): Promise<void> => {
    if (!id) throw new Error('Missing playlist id.')
    const ids = songIds.filter((item) => typeof item === 'string' && item.length > 0)
    if (ids.length === 0) throw new Error('A playlist needs at least one song.')
    await request('createPlaylist', { playlistId: id, songId: ids })
  },

  addServerPlaylistSongs: async (id: string, songIds: string[]): Promise<void> => {
    if (!id) throw new Error('Missing playlist id.')
    const ids = songIds.filter((item) => typeof item === 'string' && item.length > 0)
    if (ids.length === 0) return
    const detail = await api.getPlaylist(id)
    const existing = new Set(detail.songs.map((song) => song.id))
    const next = ids.filter((songId, index) => !existing.has(songId) && ids.indexOf(songId) === index)
    if (next.length === 0) return
    await request('updatePlaylist', { playlistId: id, songIdToAdd: next })
  },

  renameServerPlaylist: async (id: string, name: string): Promise<void> => {
    if (!id) throw new Error('Missing playlist id.')
    const clean = name.trim()
    if (!clean) throw new Error('Give the playlist a name.')
    await request('updatePlaylist', { playlistId: id, name: clean })
  },

  setServerPlaylistPublic: async (id: string, isPublic: boolean): Promise<void> => {
    if (!id) throw new Error('Missing playlist id.')
    await request('updatePlaylist', { playlistId: id, public: Boolean(isPublic) })
  },

  getPodcasts: async (): Promise<Podcast[]> => [...readPodcasts()],

  addPodcast: async (feedUrl: string): Promise<Podcast> => {
    if (typeof feedUrl !== 'string' || !feedUrl.trim()) throw new Error('Enter a podcast feed address.')
    const url = feedUrl.trim().slice(0, 2000)
    const xml = await fetchFeedText(url)
    const parsed = parseFeed(xml, url)
    const id = podcastIdFor(url)
    const list = readPodcasts()
    const existing = list.find((item) => item.id === id)
    const podcast = trimPodcast({
      id,
      title: parsed.title,
      creator: parsed.creator,
      description: parsed.description,
      imageUrl: parsed.imageUrl,
      feedUrl: url,
      categories: parsed.categories,
      explicit: parsed.explicit,
      followed: existing?.followed ?? true,
      episodes: mergeEpisodes(parsed.episodes, existing?.episodes ?? []),
      lastFetchedAt: Date.now()
    })
    writePodcasts(existing ? list.map((item) => (item.id === id ? podcast : item)) : [...list, podcast])
    return podcast
  },

  refreshPodcast: async (id: string): Promise<Podcast> => {
    if (!id) throw new Error('Missing podcast id.')
    const before = readPodcasts().find((item) => item.id === id)
    if (!before) throw new Error('This podcast was not found.')
    const xml = await fetchFeedText(before.feedUrl)
    const parsed = parseFeed(xml, before.feedUrl)
    const list = readPodcasts()
    const existing = list.find((item) => item.id === id)
    if (!existing) throw new Error('This podcast was not found.')
    const podcast = trimPodcast({
      ...existing,
      title: parsed.title,
      creator: parsed.creator,
      description: parsed.description,
      imageUrl: parsed.imageUrl,
      categories: parsed.categories,
      explicit: parsed.explicit,
      episodes: mergeEpisodes(parsed.episodes, existing.episodes ?? []),
      lastFetchedAt: Date.now()
    })
    writePodcasts(list.map((item) => (item.id === id ? podcast : item)))
    return podcast
  },

  setPodcastFollowed: async (id: string, followed: boolean): Promise<Podcast> => {
    if (!id) throw new Error('Missing podcast id.')
    const list = readPodcasts()
    const existing = list.find((item) => item.id === id)
    if (!existing) throw new Error('This podcast was not found.')
    const podcast: Podcast = { ...existing, followed: Boolean(followed) }
    writePodcasts(list.map((item) => (item.id === id ? podcast : item)))
    return podcast
  },

  removePodcast: async (id: string): Promise<void> => {
    if (!id) return
    writePodcasts(readPodcasts().filter((item) => item.id !== id))
  },

  updatePodcastEpisode: async (
    podcastId: string,
    episodeId: string,
    patch: PodcastEpisodePatch
  ): Promise<void> => {
    let changed = false
    const next = readPodcasts().map((podcast) => {
      if (podcast.id !== podcastId) return podcast
      let touched = false
      const episodes = podcast.episodes.map((episode) => {
        if (episode.id !== episodeId) return episode
        touched = true
        return {
          ...episode,
          played: patch.played ?? episode.played,
          finished: patch.finished ?? episode.finished,
          position:
            typeof patch.position === 'number' && Number.isFinite(patch.position)
              ? Math.max(0, Math.round(patch.position))
              : episode.position
        }
      })
      if (!touched) return podcast
      changed = true
      return { ...podcast, episodes }
    })
    if (changed) writePodcasts(next)
  },

  getLyrics: async (
    title: string,
    artist: string,
    album: string,
    duration?: number
  ): Promise<LyricResult[]> => {
    if (!title || !title.trim()) throw new Error('Missing track title.')
    const current = loadSettings()
    if (!current.lyricsEnabled) return []
    const key = lyricsCacheKey(title, artist, album)
    await hydrateOffline().catch(() => undefined)
    const cached = readCachedJson<LyricResult[]>(key)
    if (cached) return cached
    if (offlineOnly()) return []
    try {
      return await fetchLyrics({
        title,
        artist: typeof artist === 'string' ? artist : '',
        album: typeof album === 'string' ? album : '',
        duration: typeof duration === 'number' && Number.isFinite(duration) ? duration : undefined,
        enabled: current.lyricsProviders
      })
    } catch {
      return []
    }
  },

  enrichGenres: async (): Promise<GenreProgress> => {
    if (genreRunning && genreRunEpoch === genreEpoch) return genreRunning
    const epoch = genreEpoch
    const run = (async (): Promise<GenreProgress> => {
      const songs = await api.getLibrarySongs().catch((): Song[] => [])
      const map = readGenreCache()
      const pending = songs.filter((song) => {
        if (song.streamUrl) return false
        if (song.genre && song.genre.trim()) return false
        if (Object.prototype.hasOwnProperty.call(map, song.id) && map[song.id]) return false
        return true
      })

      const total = pending.length
      let done = 0
      let matched = 0
      reportGenre({ done, total, matched, running: true })
      if (total === 0) {
        reportGenre({ done: 0, total: 0, matched: 0, running: false })
        return lastGenreProgress
      }

      const byArtist = new Map<string, Song[]>()
      for (const song of pending) {
        const key = (song.artist || '').trim()
        if (!key) continue
        const list = byArtist.get(key)
        if (list) list.push(song)
        else byArtist.set(key, [song])
      }

      done = pending.length - [...byArtist.values()].reduce((sum, list) => sum + list.length, 0)
      reportGenre({ done, total, matched, running: true })

      let requests = 0
      for (const [artist, group] of byArtist) {
        if (requests >= 150 || epoch !== genreEpoch) break
        requests += 1
        const found = await itunesGenresForArtist(artist)
        if (epoch !== genreEpoch) break
        const index = new Map<string, string>()
        for (const item of found) {
          const key = normalizeTitle(item.title)
          if (key && !index.has(key)) index.set(key, item.genre)
        }
        for (const song of group) {
          const key = normalizeTitle(song.title)
          let genre = index.get(key) ?? ''
          if (!genre) {
            for (const [candidate, value] of index) {
              if (candidate && (candidate.startsWith(key) || key.startsWith(candidate))) {
                genre = value
                break
              }
            }
          }
          if (!genre) {
            await sleep(120)
            genre = await deezerGenreForSong(song.title, song.artist).catch(() => '')
          }
          if (genre) {
            map[song.id] = genre
            matched += 1
          }
          done += 1
        }
        if (epoch !== genreEpoch) break
        reportGenre({ done, total, matched, running: true })
        writeStore('genres', map)
        await sleep(250)
      }

      if (epoch !== genreEpoch) return lastGenreProgress
      writeStore('genres', map)
      reportGenre({ done: total, total, matched, running: false })
      return lastGenreProgress
    })()
    genreRunning = run
    genreRunEpoch = epoch
    try {
      return await run
    } finally {
      if (genreRunning === run) genreRunning = null
    }
  },

  onGenreProgress: (listener: (progress: GenreProgress) => void) => {
    genreListeners.add(listener)
    return () => {
      genreListeners.delete(listener)
    }
  },

  importCsv: async (text: string, fileName: string): Promise<ImportResult> => {
    if (typeof text !== 'string' || text.length > 3_000_000) throw new Error('That CSV file is too large.')
    if (!text.trim()) throw new Error('The CSV file is empty.')
    const tracks = parseCsvTracks(text).slice(0, 5000)
    if (tracks.length === 0) {
      throw new Error('No songs were found in that CSV file. It needs a title and artist column.')
    }
    const library = await api.getLibrarySongs()
    const { matched, matchedCount, total, misses } = matchLibraryTracks(tracks, library)
    const baseName = (fileName || '').replace(/\.csv$/i, '').trim() || 'Imported playlist'
    const playlist = await api.saveLocalPlaylist({
      name: baseName.slice(0, 120),
      description:
        misses.length > 0
          ? `Imported from CSV. ${misses.length} ${misses.length === 1 ? 'song is' : 'songs are'} not on the server.`
          : 'Imported from CSV. Every song was found on the server.',
      kind: 'static',
      songs: matched,
      rules: [],
      match: 'all',
      source: 'CSV import'
    })
    return { playlist, matched: matchedCount, total, misses }
  },

  importTrackList: async (text: string, name: string): Promise<ImportResult> => {
    if (typeof text !== 'string' || text.length > 200_000) throw new Error('That track list is too large.')
    const trimmed = text.trim()
    if (!trimmed) throw new Error('Paste a track list first.')
    const tracks = parseTrackList(trimmed)
    if (tracks.length === 0) throw new Error('No tracks were found in that list.')
    requireSession()
    const wanted = tracks.slice(0, 2000)
    const matched: Song[] = []
    const misses: string[] = []
    const seen = new Set<string>()
    let consecutiveFailures = 0
    for (const track of wanted) {
      const missLabel = `${track.title}${track.artist ? ` — ${track.artist}` : ''}`
      if (!track.title.trim()) {
        misses.push(missLabel)
        continue
      }
      try {
        const candidates = await searchSongsForImport(`${track.title} ${track.artist}`.trim())
        consecutiveFailures = 0
        let best: Song | null = null
        let bestScore = 0
        for (const candidate of candidates.slice(0, 8)) {
          const score = scoreSearchCandidate(candidate, track)
          if (score > bestScore) {
            best = candidate
            bestScore = score
          }
        }
        if (best && bestScore >= 3) {
          if (!seen.has(best.id)) {
            seen.add(best.id)
            matched.push(best)
          }
        } else {
          misses.push(missLabel)
        }
      } catch (error) {
        if (error instanceof Error && /signed out/i.test(error.message)) throw error
        consecutiveFailures += 1
        if (consecutiveFailures >= 3) {
          throw new Error('Could not reach the server. Check your connection and try again.')
        }
        misses.push(missLabel)
      }
    }
    const playlist = await api.saveLocalPlaylist({
      name: ((typeof name === 'string' ? name.trim() : '') || 'Imported playlist').slice(0, 120),
      kind: 'static',
      songs: matched,
      rules: [],
      match: 'all',
      source: 'Text list'
    })
    return { playlist, matched: matched.length, total: wanted.length, misses }
  },

  getSettings: async (): Promise<AppSettings> => currentSettings(),

  saveSettings: async (patch: SettingsPatch): Promise<AppSettings> => {
    const next: AppSettings = { ...loadSettings(), ...cleanSettingsPatch(patch) }
    settings = next
    writeStore('settings', next)
    return currentSettings()
  },

  getLocalPlaylists: async (): Promise<LocalPlaylist[]> => [...readPlaylists()],

  saveLocalPlaylist: async (input: SavePlaylistInput): Promise<LocalPlaylist> => {
    const list = readPlaylists()
    const now = Date.now()
    const existing = input.id ? list.find((item) => item.id === input.id) : undefined
    const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : ''
    const description =
      typeof input.description === 'string' ? input.description.trim().slice(0, 300) : (existing?.description ?? '')
    const playlist: LocalPlaylist = {
      id: existing?.id ?? `local-${newId()}`,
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
    const next = existing ? list.map((item) => (item.id === playlist.id ? playlist : item)) : [...list, playlist]
    writePlaylists(next)
    return playlist
  },

  deleteLocalPlaylist: async (id: string): Promise<void> => {
    const list = readPlaylists()
    const existing = list.find((item) => item.id === id)
    writePlaylists(list.filter((item) => item.id !== id))
    if (existing?.coverArt) removeCoverFile(existing.coverArt)
    const serverCovers = readServerCovers()
    if (serverCovers[id]) {
      removeCoverFile(serverCovers[id])
      const next = { ...serverCovers }
      delete next[id]
      writeStore('serverCovers', next)
    }
  },

  choosePlaylistCover: async (playlistId: string): Promise<LocalPlaylist | null> => {
    const picked = await pickImage()
    if (!picked) return null
    const list = readPlaylists()
    const existing = list.find((item) => item.id === playlistId)
    if (!existing) throw new Error('This playlist was not found.')
    const fileName = `${playlistId}${picked.ext}`
    saveCoverFile(fileName, picked.dataUrl)
    if (existing.coverArt && existing.coverArt !== fileName) removeCoverFile(existing.coverArt)
    const updated: LocalPlaylist = { ...existing, coverArt: fileName, updatedAt: Date.now() }
    writePlaylists(list.map((item) => (item.id === playlistId ? updated : item)))
    return updated
  },

  clearPlaylistCover: async (playlistId: string): Promise<LocalPlaylist> => {
    const list = readPlaylists()
    const existing = list.find((item) => item.id === playlistId)
    if (!existing) throw new Error('This playlist was not found.')
    if (existing.coverArt) removeCoverFile(existing.coverArt)
    const updated: LocalPlaylist = { ...existing, coverArt: null, updatedAt: Date.now() }
    writePlaylists(list.map((item) => (item.id === playlistId ? updated : item)))
    return updated
  },

  getServerPlaylistCovers: async (): Promise<Record<string, string>> => ({ ...readServerCovers() }),

  chooseServerPlaylistCover: async (playlistId: string): Promise<Record<string, string> | null> => {
    const picked = await pickImage()
    if (!picked) return null
    const covers = readServerCovers()
    const fileName = `server-${playlistId.replace(/[^a-zA-Z0-9_-]/g, '')}${picked.ext}`
    saveCoverFile(fileName, picked.dataUrl)
    const old = covers[playlistId]
    if (old && old !== fileName) removeCoverFile(old)
    const next = { ...covers, [playlistId]: fileName }
    writeStore('serverCovers', next)
    return next
  },

  clearServerPlaylistCover: async (playlistId: string): Promise<Record<string, string>> => {
    const covers = readServerCovers()
    const old = covers[playlistId]
    if (!old) return { ...covers }
    removeCoverFile(old)
    const next = { ...covers }
    delete next[playlistId]
    writeStore('serverCovers', next)
    return next
  },

  recordPlay: async (songId: string, completed: boolean): Promise<void> => {
    if (!songId) return
    const stats = readStats()
    const base = statFor(stats, songId)
    const next = {
      ...base,
      plays: base.plays + 1,
      completions: base.completions + (completed ? 1 : 0),
      lastPlayedAt: Date.now()
    }
    stats[songId] = { ...next, score: scoreFor(next) }
    writeStore('stats', stats)
  },

  recordSkip: async (songId: string, early = false): Promise<void> => {
    if (!songId) return
    const stats = readStats()
    const base = statFor(stats, songId)
    const next = { ...base, skips: base.skips + 1, earlySkips: base.earlySkips + (early ? 1 : 0) }
    stats[songId] = { ...next, score: scoreFor(next) }
    writeStore('stats', stats)
  },

  recordLoop: async (songId: string): Promise<void> => {
    if (!songId) return
    const stats = readStats()
    const base = statFor(stats, songId)
    const next = { ...base, loops: base.loops + 1 }
    stats[songId] = { ...next, score: scoreFor(next) }
    writeStore('stats', stats)
  },

  getStats: async (): Promise<PlayStats> => ({ ...readStats() }),

  getInstalled: async (): Promise<InstalledItem[]> => {
    void hydrateOffline().catch(() => undefined)
    return [...readInstalled()]
  },

  installSongs: async (songs: Song[]): Promise<InstallResult> => {
    const targets = Array.isArray(songs) ? songs.filter((song) => song && song.id) : []
    if (targets.length === 0) throw new Error('Choose at least one track or album.')
    if (installJob) throw new Error('Another install is still running. Wait for it to finish or cancel it.')
    const job = { cancelled: false, controller: new AbortController() }
    installJob = job
    const jobEpoch = offlineGeneration
    const folder = OFFLINE_FOLDER
    const installed: InstalledItem[] = []
    const failed: InstallResult['failed'] = []
    const newIds: string[] = []
    try {
      await hydrateOffline()
      const before = new Set(readInstalled().map((item) => item.songId))
      let done = 0
      for (const song of targets) {
        if (job.cancelled) break
        emitInstall({ done, total: targets.length, title: song.title, songId: song.id, bytesDone: 0 })
        if (song.streamUrl) {
          failed.push({ title: song.title, error: 'Radio streams cannot be saved.' })
        } else {
          try {
            const url = mediaUrl('stream', { id: song.id })
            if (!url) throw new Error('Sign in again to download this track.')
            const response = await fetch(url, { signal: job.controller.signal })
            if (!response.ok) throw new Error(`The server answered with HTTP ${response.status}.`)
            const type = (response.headers.get('content-type') || '').toLowerCase()
            if (/text\/|json|html|xml/.test(type)) {
              throw new Error('The server did not send an audio file.')
            }
            const blob = await response.blob()
            if (!blob || blob.size < 512) throw new Error('The server sent an empty file.')
            if (/text\/|json|html|xml/.test((blob.type || '').toLowerCase())) {
              throw new Error('The server did not send an audio file.')
            }
            if (job.cancelled || jobEpoch !== offlineGeneration) break
            const installedAt = Date.now()
            await putOfflineAudio(song.id, blob, blob.type || 'audio/mpeg')
            const oldUrl = offlineUrls.get(song.id)
            if (oldUrl) retiredUrls.push(oldUrl)
            offlineUrls.set(song.id, URL.createObjectURL(blob))
            const meta = await cacheSongMetadata(song, job.controller.signal)
            if (job.cancelled || jobEpoch !== offlineGeneration) break
            await putOfflineSongMeta({
              songId: song.id,
              title: song.title,
              artist: song.artist,
              installedAt,
              coverArt: song.coverArt ?? null,
              lyricsKey: meta.lyricsKey,
              artistKey: meta.artistKey
            })
            if (!before.has(song.id)) newIds.push(song.id)
            installed.push({
              songId: song.id,
              title: song.title,
              artist: song.artist,
              path: OFFLINE_FOLDER,
              installedAt
            })
          } catch (error) {
            if (job.cancelled) break
            failed.push({
              title: song.title,
              error: error instanceof Error ? error.message : 'Download failed.'
            })
          }
        }
        done += 1
        emitInstall({ done, total: targets.length, title: song.title, songId: song.id })
      }
      if (job.cancelled) {
        await removeOfflineSongs(newIds).catch(() => undefined)
        for (const id of newIds) {
          const url = offlineUrls.get(id)
          if (url) {
            retiredUrls.push(url)
            offlineUrls.delete(id)
          }
        }
        emitInstall({ done, total: targets.length, title: '', cancelled: true })
        return { installed: [], failed, folder, cancelled: true }
      }
      if (jobEpoch !== offlineGeneration) {
        emitInstall({ done, total: targets.length, title: '', cancelled: true })
        return { installed: [], failed, folder, cancelled: true }
      }
      const byId = new Map(readInstalled().map((item) => [item.songId, item]))
      for (const item of installed) byId.set(item.songId, item)
      writeInstalled([...byId.values()])
      emitInstall({ done: targets.length, total: targets.length, title: '' })
      return { installed, failed, folder }
    } finally {
      if (installJob === job) installJob = null
    }
  },

  uninstallSongs: async (songIds: string[]): Promise<InstalledItem[]> => {
    if (!Array.isArray(songIds)) throw new Error('Missing tracks.')
    const ids = songIds.filter((item): item is string => typeof item === 'string' && item.length > 0)
    if (ids.length === 0) return []
    await hydrateOffline().catch(() => undefined)
    const list = readInstalled()
    const remove = new Set(ids)
    const removed = list.filter((item) => remove.has(item.songId))
    writeInstalled(list.filter((item) => !remove.has(item.songId)))
    const allMetas = await listOfflineSongs().catch(() => [])
    const removedMetas = allMetas.filter((item) => remove.has(item.songId))
    await removeOfflineSongs(ids).catch(() => undefined)
    const remainingMetas = allMetas.filter((item) => !remove.has(item.songId))
    const used = new Set<string>()
    for (const item of remainingMetas) {
      if (item.coverArt) used.add(`cover:${item.coverArt}`)
      if (item.lyricsKey) used.add(item.lyricsKey)
      if (item.artistKey) {
        used.add(`artist:${item.artistKey}`)
        used.add(`artistimg:${item.artistKey}`)
      }
    }
    const candidates = new Set<string>()
    for (const item of removedMetas) {
      if (item.coverArt) candidates.add(`cover:${item.coverArt}`)
      if (item.lyricsKey) candidates.add(item.lyricsKey)
      if (item.artistKey) {
        candidates.add(`artist:${item.artistKey}`)
        candidates.add(`artistimg:${item.artistKey}`)
      }
    }
    const drop = [...candidates].filter((key) => !used.has(key))
    if (drop.length > 0) await removeOfflineAssets(drop).catch(() => undefined)
    for (const id of ids) {
      const url = offlineUrls.get(id)
      if (url) {
        retiredUrls.push(url)
        offlineUrls.delete(id)
      }
    }
    return removed
  },

  cancelInstall: async (): Promise<void> => {
    if (installJob) {
      installJob.cancelled = true
      try {
        installJob.controller.abort()
      } catch {
      }
    }
  },

  prefetchSong: async (): Promise<void> => undefined,

  openInstallFolder: async (): Promise<void> => undefined,

  chooseInstallDir: async (): Promise<string | null> => null,

  getPaths: async (): Promise<AppPaths> => {
    const storage = 'App storage on this iPhone'
    return {
      userData: storage,
      installDir: storage,
      backupDir: storage,
      settingsFile: 'settings (app storage)',
      playlistsFile: 'playlists (app storage)',
      statsFile: 'stats (app storage)'
    }
  },

  backupNow: async (): Promise<string> => 'App storage on this iPhone',

  resetLocalData: async (): Promise<void> => {
    offlineGeneration += 1
    genreEpoch += 1
    lastGenreProgress = { done: 0, total: 0, matched: 0, running: false }
    if (installJob) {
      installJob.cancelled = true
      try {
        installJob.controller.abort()
      } catch {
      }
      for (let i = 0; i < 100 && installJob; i += 1) await sleep(50)
    }
    session = null
    settings = null
    libraryCache = null
    for (const [id, url] of offlineUrls) {
      URL.revokeObjectURL(url)
      offlineUrls.delete(id)
    }
    for (const url of retiredUrls) URL.revokeObjectURL(url)
    retiredUrls.length = 0
    await clearOfflineSongs().catch(() => undefined)
    offlineHydrated = null
    try {
      const keys: string[] = []
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i)
        if (key && key.startsWith(PREFIX)) keys.push(key)
      }
      for (const key of keys) localStorage.removeItem(key)
    } catch {
    }
  },

  onInstallProgress: (listener: (progress: InstallProgress) => void) => {
    installListeners.add(listener)
    return () => {
      installListeners.delete(listener)
    }
  },

  openMiniplayer: async (): Promise<void> => undefined,
  closeMiniplayer: async (): Promise<void> => undefined,
  showMainWindow: async (): Promise<void> => undefined,

  updateThumbarState: (_state: ThumbarState): void => undefined,
  updateMiniState: (_state: MiniPlayerState): void => undefined,
  onMiniState: (_listener: (state: MiniPlayerState) => void) => () => undefined,
  miniReady: (): void => undefined,
  sendMiniCommand: (_command: MiniCommand): void => undefined,
  onMiniCommand: (_listener: (command: MiniCommand) => void) => () => undefined,

  startCast: async (): Promise<CastInfo> => {
    try {
      const cast = await getCastPlugin()
      await cast.showRoutePicker()
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (/not implemented|not available/i.test(message)) {
        throw new Error('The AirPlay picker is not ready in this build. Use iPhone Control Center to pick an AirPlay device.')
      }
      throw error instanceof Error ? error : new Error('Could not open the AirPlay device list.')
    }
    return castInfoSnapshot()
  },
  stopCast: async (): Promise<CastInfo> => {
    try {
      const cast = await getCastPlugin()
      await cast.hideRoutePicker()
      await cast.disconnectCast()
    } catch {
    }
    castDevice = null
    castState = null
    return castInfoSnapshot()
  },
  getCastInfo: async (): Promise<CastInfo> => castInfoSnapshot(),
  getCastConnectInfo: async (): Promise<CastConnectInfo> => {
    let output: CastOutput = { name: 'This iPhone', kind: 'speaker' }
    let devices: CastDevice[] = []
    try {
      const plugin = await getCastPlugin()
      const info = await plugin.getConnectInfo()
      const rawOutput = info?.output && typeof info.output === 'object' ? (info.output as Record<string, unknown>) : null
      if (rawOutput && typeof rawOutput.name === 'string') {
        output = { name: rawOutput.name, kind: normalizeOutputKind(rawOutput.kind) }
      }
      const rawDevices = Array.isArray(info?.devices) ? (info.devices as Array<Record<string, unknown>>) : []
      devices = rawDevices
        .map((item): CastDevice | null => {
          const host = typeof item.host === 'string' ? item.host : ''
          if (!host) return null
          const kind = item.kind === 'speaker' || item.kind === 'group' ? item.kind : 'tv'
          return {
            id: typeof item.id === 'string' && item.id ? item.id : host,
            name: typeof item.name === 'string' && item.name ? item.name : host,
            model: typeof item.model === 'string' ? item.model : '',
            host,
            port: typeof item.port === 'number' && Number.isFinite(item.port) ? item.port : 8009,
            kind
          }
        })
        .filter((item): item is CastDevice => item !== null)
    } catch {
    }
    return { devices, active: castDevice, output }
  },
  connectCastDevice: async (device: CastDevice): Promise<CastInfo> => {
    const plugin = await getCastPlugin()
    try {
      await plugin.connectCast({
        id: device.id,
        name: device.name,
        model: device.model || '',
        host: device.host,
        port: device.port || 8009
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      throw new Error(message || 'Could not connect to this TV.')
    }
    castDevice = device
    castState = null
    if (!castListener) {
      try {
        castListener = await plugin.addListener('castStopped', () => {
          castDevice = null
          castState = null
        })
      } catch {
      }
    }
    void pushCastState()
    return castInfoSnapshot()
  },
  disconnectCastDevice: async (): Promise<CastInfo> => {
    try {
      const plugin = await getCastPlugin()
      await plugin.disconnectCast()
    } catch {
    }
    castDevice = null
    castState = null
    return castInfoSnapshot()
  },
  openAudioSettings: async (): Promise<void> => {
    try {
      const plugin = await getCastPlugin()
      await plugin.showRoutePicker()
    } catch (error) {
      throw error instanceof Error ? error : new Error('Could not open the audio device list.')
    }
  },
  updateCastState: (state: CastState): void => {
    castState = state
    if (!castDevice) return
    if (castPushing) {
      castAgain = true
      return
    }
    void pushCastState()
  },
  onCastCommand: (_listener: (command: CastCommand) => void) => () => undefined
}

export function installIosBridge(): void {
  window.tosho = api
  try {
    document.documentElement.classList.add('is-ios')
  } catch {
  }
  try {
    const root = document.documentElement.style
    ;(window as unknown as { __toshoSetInsets?: (t: number, b: number, l: number, r: number) => void }).__toshoSetInsets =
      (t, b, l, r) => {
        root.setProperty('--safe-top', `${t}px`)
        root.setProperty('--safe-bottom', `${b}px`)
        root.setProperty('--safe-left', `${l}px`)
        root.setProperty('--safe-right', `${r}px`)
      }
    const handlers = (window as unknown as { webkit?: { messageHandlers?: Record<string, { postMessage: (value: string) => void }> } }).webkit?.messageHandlers
    handlers?.toshoInsets?.postMessage('get')
  } catch {
  }
  setMediaUrlBuilder({
    coverArtUrl: (id, size) => coverArtUrl(id, size),
    streamUrl: (id) => streamUrl(id),
    imageProxyUrl: (url) => imageProxyUrl(url),
    playlistCoverUrl: (fileName) => playlistCoverUrl(fileName),
    radioUrl: (url) => url
  })
  void hydrateOffline().catch(() => undefined)
}
