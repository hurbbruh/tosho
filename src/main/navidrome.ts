import { app, safeStorage } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { isIP } from 'node:net'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { Readable } from 'node:stream'
import type {
  Album,
  AlbumDetail,
  AlbumListType,
  Artist,
  ArtistDetail,
  FolderEntry,
  FolderListing,
  Genre,
  LoginInput,
  PlaylistDetail,
  PlaylistSummary,
  RadioStation,
  SearchResults,
  Session,
  Song,
  StarInput,
  Starred
} from '../shared/types'
import { findInstalled, resolvePlaylistCoverPath } from './store'

const API_VERSION = '1.16.1'
const CLIENT_NAME = 'Tosho'
const REQUEST_TIMEOUT_MS = 15_000
const ALBUM_PAGE_SIZE = 500

const ALBUM_LIST_TYPES: ReadonlySet<string> = new Set<AlbumListType>([
  'newest',
  'recent',
  'frequent',
  'random',
  'starred',
  'alphabeticalByName',
  'alphabeticalByArtist'
])

type ParamValue = string | number | boolean | undefined | string[]

interface InternalSession {
  serverUrl: string
  username: string
  password: string
}

interface StoredSession {
  serverUrl: string
  username: string
  encryptedPassword: string
}

interface SubsonicError {
  code?: number
  message?: string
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
  error?: SubsonicError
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

interface SubsonicEnvelope {
  'subsonic-response'?: SubsonicResponse
}

let session: InternalSession | null = null
let libraryCache: { timestamp: number; songs: Song[] } | null = null
const LIBRARY_CACHE_MS = 60_000

function sessionFilePath(): string {
  return join(app.getPath('userData'), 'session.json')
}

export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new Error('Enter your Navidrome server address.')
  }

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

export async function initSession(): Promise<void> {
  session = null
  try {
    const stored = JSON.parse(await readFile(sessionFilePath(), 'utf8')) as StoredSession
    if (!stored.serverUrl || !stored.username || !stored.encryptedPassword) return
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return

    const decrypted = await safeStorage.decryptStringAsync(
      Buffer.from(stored.encryptedPassword, 'base64')
    )
    session = {
      serverUrl: normalizeServerUrl(stored.serverUrl),
      username: stored.username,
      password: decrypted.result
    }
  } catch {
    session = null
  }
}

async function persistSession(current: InternalSession): Promise<void> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    await rm(sessionFilePath(), { force: true }).catch(() => undefined)
    return
  }

  const encryptedPassword = await safeStorage.encryptStringAsync(current.password)
  const stored: StoredSession = {
    serverUrl: current.serverUrl,
    username: current.username,
    encryptedPassword: encryptedPassword.toString('base64')
  }

  const file = sessionFilePath()
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(stored), { encoding: 'utf8', mode: 0o600 })
}

export function getSession(): Session | null {
  if (!session) return null
  return { serverUrl: session.serverUrl, username: session.username }
}

export async function login(input: LoginInput): Promise<Session> {
  const serverUrl = normalizeServerUrl(input.serverUrl)
  const username = input.username.trim()
  if (!username) throw new Error('Enter your Navidrome username.')
  if (!input.password) throw new Error('Enter your Navidrome password.')

  const candidate: InternalSession = { serverUrl, username, password: input.password }
  await request(candidate, 'ping', {})

  session = candidate
  libraryCache = null
  await persistSession(candidate).catch((error: unknown) => {
    console.warn('Could not save the session:', error)
  })

  return { serverUrl, username }
}

export async function logout(): Promise<void> {
  session = null
  libraryCache = null
  await rm(sessionFilePath(), { force: true })
}

function requireSession(): InternalSession {
  if (!session) throw new Error('You are signed out. Sign in again to continue.')
  return session
}

function buildApiUrl(current: InternalSession, method: string, params: Record<string, ParamValue>): URL {
  const url = new URL(`${current.serverUrl}/rest/${method}.view`)
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const entry of value) url.searchParams.append(key, entry)
    } else {
      url.searchParams.set(key, String(value))
    }
  }

  const salt = randomBytes(8).toString('hex')
  const token = createHash('md5').update(`${current.password}${salt}`).digest('hex')

  url.searchParams.set('u', current.username)
  url.searchParams.set('t', token)
  url.searchParams.set('s', salt)
  url.searchParams.set('v', API_VERSION)
  url.searchParams.set('c', CLIENT_NAME)
  url.searchParams.set('f', 'json')

  return url
}

function describeNetworkError(error: unknown): string {
  const details = error as { name?: string; cause?: { code?: string } }
  const code = details.cause?.code

  if (details.name === 'TimeoutError' || details.name === 'AbortError') {
    return 'The server took too long to answer.'
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return 'Server address not found. Check the server URL.'
  }
  if (code === 'ECONNREFUSED') {
    return 'Cannot connect to the server. Check that Navidrome is running and the port is correct.'
  }
  if (
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'CERT_HAS_EXPIRED' ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID'
  ) {
    return 'The server has an HTTPS certificate that this app does not trust.'
  }

  return 'Cannot reach the server. Check the server URL and that Navidrome is running.'
}

function describeApiError(error: SubsonicError | undefined): string {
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
  current: InternalSession,
  method: string,
  params: Record<string, ParamValue>
): Promise<T> {
  const url = buildApiUrl(current, method, params)

  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
  } catch (error) {
    throw new Error(describeNetworkError(error))
  }

  if (!response.ok) {
    throw new Error(`The server answered with HTTP ${response.status}. Check the server URL.`)
  }

  let envelope: SubsonicEnvelope
  try {
    envelope = JSON.parse(await response.text()) as SubsonicEnvelope
  } catch {
    throw new Error('The server did not return a Navidrome API response. Check the server URL.')
  }

  const body = envelope['subsonic-response']
  if (!body) {
    throw new Error('The server did not return a Navidrome API response. Check the server URL.')
  }
  if (body.status !== 'ok') {
    throw new Error(describeApiError(body.error))
  }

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

export async function getAlbums(type: AlbumListType): Promise<Album[]> {
  if (!ALBUM_LIST_TYPES.has(type)) throw new Error('Unknown album list.')

  const body = await request(requireSession(), 'getAlbumList2', {
    type,
    size: ALBUM_PAGE_SIZE,
    offset: 0
  })
  return (body.albumList2?.album ?? []).map(toAlbum).filter((album) => album.id)
}

export async function getArtists(): Promise<Artist[]> {
  const body = await request(requireSession(), 'getArtists', {})
  const indexes = body.artists?.index ?? []
  return indexes
    .flatMap((index) => index.artist ?? [])
    .map(toArtist)
    .filter((artist) => artist.id)
}

export async function getArtist(id: string): Promise<ArtistDetail> {
  if (!id) throw new Error('Missing artist id.')

  const body = await request(requireSession(), 'getArtist', { id })
  const raw = body.artist
  if (!raw) throw new Error('Artist not found.')

  const albums = (raw.album ?? []).map(toAlbum).filter((album) => album.id)
  return {
    artist: toArtist({ ...raw, albumCount: raw.albumCount ?? albums.length }),
    albums
  }
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
  if (!id) throw new Error('Missing album id.')

  const body = await request(requireSession(), 'getAlbum', { id })
  const raw = body.album
  if (!raw) throw new Error('Album not found.')

  const album = toAlbum(raw)
  const songs = (raw.song ?? [])
    .map(toSong)
    .filter((song) => song.id)
    .sort((a, b) => (a.track ?? Number.MAX_SAFE_INTEGER) - (b.track ?? Number.MAX_SAFE_INTEGER))

  return { album, songs }
}

export async function searchSongs(query: string, songCount = 20): Promise<Song[]> {
  const body = await request(requireSession(), 'search3', {
    query,
    songCount,
    albumCount: 0,
    artistCount: 0
  })
  return (body.searchResult3?.song ?? []).map(toSong).filter((song) => song.id)
}

export async function searchLibrary(query: string): Promise<SearchResults> {
  const trimmed = query.trim()
  if (!trimmed) return { songs: [], albums: [], artists: [] }
  const body = await request(requireSession(), 'search3', {
    query: trimmed,
    songCount: 60,
    albumCount: 30,
    artistCount: 30
  })
  const result = body.searchResult3
  return {
    songs: (result?.song ?? []).map(toSong).filter((song) => song.id),
    albums: (result?.album ?? []).map(toAlbum).filter((album) => album.id),
    artists: (result?.artist ?? []).map(toArtist).filter((artist) => artist.id)
  }
}

export async function getLibrarySongs(): Promise<Song[]> {
  const current = requireSession()
  if (libraryCache && Date.now() - libraryCache.timestamp < LIBRARY_CACHE_MS) {
    return libraryCache.songs
  }
  try {
    const body = await request(current, 'search3', {
      query: '',
      songCount: 5000,
      albumCount: 0,
      artistCount: 0
    })
    const songs = (body.searchResult3?.song ?? []).map(toSong).filter((song) => song.id)
    if (songs.length > 0) {
      libraryCache = { timestamp: Date.now(), songs }
      return songs
    }
  } catch {
  }
  const fallback = await request(current, 'getRandomSongs', { size: 500 })
  const songs = (fallback.randomSongs?.song ?? []).map(toSong).filter((song) => song.id)
  if (songs.length > 0) libraryCache = { timestamp: Date.now(), songs }
  return songs
}

export async function getGenres(): Promise<Genre[]> {
  const body = await request(requireSession(), 'getGenres', {})
  return (body.genres?.genre ?? [])
    .map((genre) => ({
      name: genre.value?.trim() || '',
      songCount: genre.songCount ?? 0,
      albumCount: genre.albumCount ?? 0
    }))
    .filter((genre) => genre.name)
    .sort((a, b) => b.songCount - a.songCount)
}

export async function getSongsByGenre(genre: string): Promise<Song[]> {
  if (!genre) throw new Error('Missing genre.')
  const body = await request(requireSession(), 'getSongsByGenre', {
    genre,
    count: 500,
    offset: 0
  })
  return (body.songsByGenre?.song ?? []).map(toSong).filter((song) => song.id)
}

export async function getStarred(): Promise<Starred> {
  const body = await request(requireSession(), 'getStarred2', {})
  return {
    songs: (body.starred2?.song ?? []).map(toSong).filter((song) => song.id),
    albums: (body.starred2?.album ?? []).map(toAlbum).filter((album) => album.id),
    artists: (body.starred2?.artist ?? []).map(toArtist).filter((artist) => artist.id)
  }
}

export async function setStar(input: StarInput): Promise<void> {
  const method = input.starred ? 'star' : 'unstar'
  const key = input.kind === 'song' ? 'id' : input.kind === 'album' ? 'albumId' : 'artistId'
  await request(requireSession(), method, { [key]: input.id })
}

export async function getRadioStations(): Promise<RadioStation[]> {
  const body = await request(requireSession(), 'getInternetRadioStations', {})
  return (body.internetRadioStations?.internetRadioStation ?? [])
    .map((station) => ({
      id: String(station.id ?? ''),
      name: station.name?.trim() || 'Radio station',
      streamUrl: station.streamUrl?.trim() || '',
      homePageUrl: station.homePageUrl?.trim() || null
    }))
    .filter((station) => station.id && station.streamUrl)
}

export async function getFolders(id: string | null): Promise<FolderListing> {
  const current = requireSession()
  if (!id) {
    const body = await request(current, 'getIndexes', {})
    return {
      id: null,
      name: 'Folders',
      entries: (body.indexes?.child ?? []).map(toFolderEntry).filter((entry) => entry.id)
    }
  }
  const body = await request(current, 'getMusicDirectory', { id })
  return {
    id,
    name: body.directory?.name?.trim() || 'Folder',
    entries: (body.directory?.child ?? []).map(toFolderEntry).filter((entry) => entry.id)
  }
}

export async function getServerPlaylists(): Promise<PlaylistSummary[]> {
  const body = await request(requireSession(), 'getPlaylists', {})
  return (body.playlists?.playlist ?? []).map(toPlaylistSummary).filter((playlist) => playlist.id)
}

export async function getServerPlaylist(id: string): Promise<PlaylistDetail> {
  if (!id) throw new Error('Missing playlist id.')
  const body = await request(requireSession(), 'getPlaylist', { id })
  const raw = body.playlist
  if (!raw) throw new Error('Playlist not found.')
  return {
    playlist: toPlaylistSummary(raw),
    songs: (raw.entry ?? []).map(toSong).filter((song) => song.id)
  }
}

export async function deleteServerPlaylist(id: string): Promise<void> {
  if (!id) throw new Error('Missing playlist id.')
  await request(requireSession(), 'deletePlaylist', { id })
}

export async function reorderServerPlaylist(id: string, songIds: string[]): Promise<void> {
  if (!id) throw new Error('Missing playlist id.')
  const ids = songIds.filter((item) => typeof item === 'string' && item.length > 0)
  if (ids.length === 0) throw new Error('A playlist needs at least one song.')
  await request(requireSession(), 'createPlaylist', { playlistId: id, songId: ids })
}

export async function addServerPlaylistSongs(id: string, songIds: string[]): Promise<void> {
  if (!id) throw new Error('Missing playlist id.')
  const ids = songIds.filter((item) => typeof item === 'string' && item.length > 0)
  if (ids.length === 0) return
  const detail = await getServerPlaylist(id)
  const existing = new Set(detail.songs.map((song) => song.id))
  const next = ids.filter((songId, index) => !existing.has(songId) && ids.indexOf(songId) === index)
  if (next.length === 0) return
  await request(requireSession(), 'updatePlaylist', { playlistId: id, songIdToAdd: next })
}

export async function setServerPlaylistPublic(id: string, isPublic: boolean): Promise<void> {
  if (!id) throw new Error('Missing playlist id.')
  await request(requireSession(), 'updatePlaylist', { playlistId: id, public: Boolean(isPublic) })
}

export async function renameServerPlaylist(id: string, name: string): Promise<void> {
  if (!id) throw new Error('Missing playlist id.')
  const clean = name.trim()
  if (!clean) throw new Error('Give the playlist a name.')
  await request(requireSession(), 'updatePlaylist', { playlistId: id, name: clean })
}

export async function saveServerPlaylist(input: {
  id?: string | null
  name: string
  comment?: string
  songIds: string[]
}): Promise<PlaylistSummary> {
  const current = requireSession()
  const name = input.name.trim().slice(0, 120)
  if (!name) throw new Error('Give the playlist a name.')
  const ids = input.songIds.filter((item) => typeof item === 'string' && item.length > 0)
  let playlistId = input.id ?? null
  if (!playlistId) {
    const params: Record<string, ParamValue> = { name }
    if (ids.length > 0) params.songId = ids
    const body = await request(current, 'createPlaylist', params)
    const raw = body.playlist
    if (raw?.id) {
      playlistId = toPlaylistSummary(raw).id
    } else {
      const list = await getServerPlaylists()
      const found = [...list].reverse().find((item) => item.name === name)
      if (!found) throw new Error('The server did not save the playlist.')
      playlistId = found.id
    }
  }
  await request(current, 'updatePlaylist', {
    playlistId,
    name,
    comment: (input.comment ?? '').slice(0, 300)
  })
  if (ids.length > 0) {
    await request(current, 'createPlaylist', { playlistId, songId: ids })
  } else {
    const detail = await getServerPlaylist(playlistId)
    if (detail.songs.length > 0) {
      await request(current, 'updatePlaylist', {
        playlistId,
        songIndexToRemove: detail.songs.map((_, index) => String(index))
      })
    }
  }
  return (await getServerPlaylist(playlistId)).playlist
}

export async function scrobble(songId: string): Promise<void> {
  if (!songId) return
  await request(requireSession(), 'scrobble', { id: songId, submission: true })
}

export async function getArtistInfo2(
  id: string
): Promise<{ biography: string; imageUrl: string | null; externalUrl: string | null } | null> {
  if (!id) return null
  try {
    const body = await request(requireSession(), 'getArtistInfo2', { id })
    const info = body.artistInfo2
    if (!info) return null
    const imageUrl = info.largeImageUrl || info.mediumImageUrl || info.smallImageUrl || null
    return {
      biography: typeof info.biography === 'string' ? info.biography.trim() : '',
      imageUrl: imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : null,
      externalUrl: info.externalUrl && /^https?:\/\//i.test(info.externalUrl) ? info.externalUrl : null
    }
  } catch {
    return null
  }
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav'
}

function safeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 140)
}

export async function downloadSong(
  song: Song,
  dir: string,
  signal?: AbortSignal,
  onProgress?: (received: number, total: number | null) => void
): Promise<string> {
  const current = requireSession()
  await mkdir(dir, { recursive: true })
  const url = buildApiUrl(current, 'stream', { id: song.id })
  const timeout = AbortSignal.timeout(120_000)
  const combined = signal ? AbortSignal.any([timeout, signal]) : timeout
  let response: Response
  try {
    response = await fetch(url, { signal: combined })
  } catch {
    if (signal?.aborted) throw new Error('Install cancelled.')
    throw new Error('Could not reach the media server.')
  }
  if (!response.ok || !response.body) {
    throw new Error(`The server answered with HTTP ${response.status}.`)
  }
  const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  const ext = EXTENSION_BY_TYPE[contentType] ?? '.mp3'
  let base = safeFileName(`${song.artist} - ${song.title}`) || safeFileName(song.title) || 'track'
  if (extname(base).toLowerCase() === ext) base = base.slice(0, -ext.length)
  const tag = safeFileName(song.id).replace(/\s+/g, '').slice(0, 8)
  if (tag) base = `${base} [${tag}]`
  const filePath = join(dir, `${base}${ext}`)
  const lengthHeader = Number(response.headers.get('content-length') ?? '0')
  const totalBytes = Number.isFinite(lengthHeader) && lengthHeader > 0 ? lengthHeader : null
  let received = 0
  onProgress?.(0, totalBytes)
  const output = createWriteStream(filePath)
  let outputError: Error | null = null
  output.on('error', (error) => {
    if (!outputError) outputError = error
  })
  const reader = response.body.getReader()
  try {
    for (;;) {
      if (outputError) throw outputError
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      received += value.byteLength
      onProgress?.(received, totalBytes)
      if (!output.write(value)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = (): void => {
            output.off('error', onError)
            resolve()
          }
          const onError = (error: Error): void => {
            output.off('drain', onDrain)
            reject(error)
          }
          output.once('drain', onDrain)
          output.once('error', onError)
        })
      }
    }
    await new Promise<void>((resolve, reject) => {
      output.end((error?: Error | null) => (error ? reject(error) : resolve()))
    })
    if (outputError) throw outputError
  } catch (error) {
    output.destroy()
    await reader.cancel().catch(() => undefined)
    await rm(filePath, { force: true }).catch(() => undefined)
    if (signal?.aborted) throw new Error('Install cancelled.')
    throw error
  }
  return filePath
}

interface StreamPrefetch {
  contentType: string
  total: number
  data: Buffer
  createdAt: number
}

const PREFETCH_BYTES = 393_216
const PREFETCH_TTL_MS = 120_000
const prefetchCache = new Map<string, StreamPrefetch>()

export async function prefetchStream(id: string): Promise<void> {
  if (!session || !id) return
  const existing = prefetchCache.get(id)
  if (existing && Date.now() - existing.createdAt < PREFETCH_TTL_MS) return
  const url = buildApiUrl(session, 'stream', { id })
  try {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${PREFETCH_BYTES - 1}` },
      signal: AbortSignal.timeout(25_000)
    })
    if (!response.ok || !response.body) return
    const contentType = (response.headers.get('content-type') ?? 'audio/mpeg').split(';')[0].trim()
    if (response.status === 200) {
      const length = Number(response.headers.get('content-length') ?? '0')
      if (length > 0 && length <= PREFETCH_BYTES) {
        const data = Buffer.from(await response.arrayBuffer())
        storePrefetch(id, { contentType, total: length, data, createdAt: Date.now() })
      } else {
        await response.body.cancel().catch(() => undefined)
      }
      return
    }
    if (response.status !== 206) {
      await response.body.cancel().catch(() => undefined)
      return
    }
    const match = /bytes \d+-\d+\/(\d+)/.exec(response.headers.get('content-range') ?? '')
    const total = match ? Number(match[1]) : 0
    if (!total) {
      await response.body.cancel().catch(() => undefined)
      return
    }
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let received = 0
    try {
      while (received < PREFETCH_BYTES) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        chunks.push(value)
        received += value.byteLength
      }
    } finally {
      await reader.cancel().catch(() => undefined)
    }
    const data = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
    if (data.length > 0) {
      storePrefetch(id, { contentType, total, data: data.subarray(0, PREFETCH_BYTES), createdAt: Date.now() })
    }
  } catch {
  }
}

function storePrefetch(id: string, entry: StreamPrefetch): void {
  prefetchCache.delete(id)
  prefetchCache.set(id, entry)
  while (prefetchCache.size > 4) {
    const oldest = prefetchCache.keys().next().value
    if (oldest === undefined) break
    prefetchCache.delete(oldest)
  }
}

function concatStream(first: Uint8Array, rest: ReadableStream<Uint8Array> | null): ReadableStream<Uint8Array> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let cancelled = false
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(first)
        if (!rest) {
          controller.close()
          return
        }
        reader = rest.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (cancelled) return
          if (done) break
          if (value) controller.enqueue(value)
        }
        if (!cancelled) controller.close()
      } catch (error) {
        if (!cancelled) controller.error(error)
      }
    },
    cancel() {
      cancelled = true
      if (reader) void reader.cancel().catch(() => undefined)
      else if (rest) void rest.cancel().catch(() => undefined)
    }
  })
}

async function servePrefetchedStream(
  current: InternalSession,
  id: string,
  request: Request
): Promise<Response | null> {
  const cached = prefetchCache.get(id)
  if (!cached) return null
  if (Date.now() - cached.createdAt > PREFETCH_TTL_MS) {
    prefetchCache.delete(id)
    return null
  }
  const total = cached.total
  const rangeHeader = request.headers.get('range')
  let start = 0
  let end = total - 1
  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader)
    if (!match) return null
    start = Number(match[1])
    if (match[2]) end = Math.min(Number(match[2]), total - 1)
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
    return null
  }
  if (start > cached.data.length) return null
  if (end - start + 1 <= cached.data.length - start) {
    const slice = cached.data.subarray(start, end + 1)
    prefetchCache.delete(id)
    const headers = new Headers(CORS_HEADERS)
    headers.set('content-type', cached.contentType)
    headers.set('accept-ranges', 'bytes')
    headers.set('content-length', String(slice.length))
    if (rangeHeader) {
      headers.set('content-range', `bytes ${start}-${end}/${total}`)
      return new Response(new Uint8Array(slice), { status: 206, headers })
    }
    return new Response(new Uint8Array(slice), { status: 200, headers })
  }

  const continuation = Math.max(cached.data.length, start)
  const upstream = await fetch(buildApiUrl(current, 'stream', { id }), {
    headers: { Range: `bytes=${continuation}-${end}` },
    signal: request.signal
  }).catch(() => null)
  if (!upstream || upstream.status !== 206 || !upstream.body) {
    if (upstream?.body) void upstream.body.cancel().catch(() => undefined)
    return null
  }
  prefetchCache.delete(id)
  const first = new Uint8Array(cached.data.subarray(start, continuation))
  const headers = new Headers(CORS_HEADERS)
  headers.set('content-type', cached.contentType)
  headers.set('accept-ranges', 'bytes')
  headers.set('content-length', String(end - start + 1))
  headers.set('content-range', `bytes ${start}-${end}/${total}`)
  return new Response(concatStream(first, upstream.body as ReadableStream<Uint8Array>), {
    status: 206,
    headers
  })
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges'
}

function mediaError(status: number, message: string): Response {
  return new Response(message, { status, headers: CORS_HEADERS })
}

async function proxyMedia(
  current: InternalSession,
  kind: 'stream' | 'cover',
  id: string,
  request: Request,
  options: { size?: string; range?: string | null; method?: string; signal?: AbortSignal }
): Promise<Response> {
  if (kind === 'stream' && request.method === 'GET') {
    const prefetched = await servePrefetchedStream(current, id, request)
    if (prefetched) return prefetched
  }
  const params: Record<string, string | undefined> = { id }
  if (kind === 'cover') params.size = options.size ?? '600'

  const url = buildApiUrl(current, kind === 'stream' ? 'stream' : 'getCoverArt', params)
  const method = options.method === 'HEAD' ? 'HEAD' : 'GET'
  const headers: Record<string, string> = {}
  if (kind === 'stream' && options.range) headers.Range = options.range

  let upstream: Response
  try {
    upstream = await fetch(url, { method, headers, signal: options.signal })
  } catch {
    return mediaError(502, 'Could not reach the media server.')
  }

  if (upstream.status !== 200 && upstream.status !== 206) {
    return mediaError(upstream.status === 404 ? 404 : 502, 'The server could not return this media.')
  }

  const outHeaders = new Headers(CORS_HEADERS)
  const copied = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'last-modified',
    'etag'
  ]
  for (const name of copied) {
    const value = upstream.headers.get(name)
    if (value) outHeaders.set(name, value)
  }
  if (kind === 'cover') {
    outHeaders.set('cache-control', 'private, max-age=86400')
  }

  return new Response(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: outHeaders
  })
}

const IMAGE_HOST_SUFFIXES = [
  'scdn.co',
  'spotifycdn.com',
  'wikimedia.org',
  'wikipedia.org',
  'last.fm',
  'fastly.net',
  'akamaized.net',
  'dzcdn.net',
  'deezer.com',
  'musicbrainz.org',
  'coverartarchive.org',
  'fanart.tv',
  'discogs.com'
]

function isPrivateIpv4(host: string): boolean {
  if (/^(127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return true
  const match = /^172\.(\d+)\./.exec(host)
  if (match) {
    const second = Number(match[1])
    return second >= 16 && second <= 31
  }
  return false
}

function isPrivateIpv6(host: string): boolean {
  const ip = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
  if (ip === '::1' || ip === '::') return true
  const mapped = /^::ffff:([0-9a-f:.]+)$/i.exec(ip)
  if (mapped) {
    const inner = mapped[1]
    if (isIP(inner) === 4) return isPrivateIpv4(inner)
    return true
  }
  return /^f[cd][0-9a-f]{0,2}:/i.test(ip) || /^fe[89ab][0-9a-f]?:/i.test(ip)
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '')
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.localhost')) return true
  const bare = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
  const kind = isIP(bare)
  if (kind === 4) return isPrivateIpv4(bare)
  if (kind === 6) return isPrivateIpv6(host)
  return isPrivateIpv4(host)
}

function imageHostAllowed(target: URL): boolean {
  const host = target.hostname.toLowerCase()
  let serverHost = ''
  try {
    serverHost = session ? new URL(session.serverUrl).hostname.toLowerCase() : ''
  } catch {
    serverHost = ''
  }
  if (serverHost && host === serverHost) return true
  if (isPrivateHost(host)) return false
  return IMAGE_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
}

async function proxyImage(imageUrl: string): Promise<Response> {
  if (imageUrl.length > 2048) return mediaError(400, 'Invalid image address.')
  let target: URL
  try {
    target = new URL(imageUrl)
  } catch {
    return mediaError(400, 'Invalid image address.')
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return mediaError(400, 'Invalid image address.')
  }
  if (!imageHostAllowed(target)) {
    return mediaError(403, 'This image source is not allowed.')
  }
  let upstream: Response
  try {
    upstream = await fetch(target, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Tosho/1.0)', Accept: 'image/*' },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000)
    })
  } catch {
    return mediaError(502, 'Could not reach the image server.')
  }
  const type = upstream.headers.get('content-type') ?? ''
  if (!upstream.ok || !type.startsWith('image/')) {
    return mediaError(upstream.status === 404 ? 404 : 502, 'The image could not be loaded.')
  }
  const outHeaders = new Headers(CORS_HEADERS)
  outHeaders.set('content-type', type)
  outHeaders.set('cache-control', 'private, max-age=86400')
  return new Response(upstream.body, { status: 200, headers: outHeaders })
}

const PLAYLIST_COVER_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif'
}

const AUDIO_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav'
}

async function serveInstalled(songId: string, request: Request): Promise<Response | null> {
  const item = findInstalled(songId)
  if (!item) return null
  let size = 0
  try {
    const info = await stat(item.path)
    if (!info.isFile()) return null
    size = info.size
  } catch {
    return null
  }
  const headers = new Headers(CORS_HEADERS)
  headers.set('content-type', AUDIO_TYPES[extname(item.path).toLowerCase()] ?? 'application/octet-stream')
  headers.set('accept-ranges', 'bytes')
  headers.set('cache-control', 'no-store')
  const range = request.headers.get('range')
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range)
    if (match) {
      const start = match[1] ? Number(match[1]) : 0
      const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
      if (start <= end && start < size) {
        headers.set('content-range', `bytes ${start}-${end}/${size}`)
        headers.set('content-length', String(end - start + 1))
        const body = Readable.toWeb(createReadStream(item.path, { start, end })) as ReadableStream
        return new Response(body, { status: 206, headers })
      }
      headers.set('content-range', `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }
  }
  headers.set('content-length', String(size))
  const body = Readable.toWeb(createReadStream(item.path)) as ReadableStream
  return new Response(body, { status: 200, headers })
}

async function servePlaylistCover(fileName: string): Promise<Response> {
  const target = resolvePlaylistCoverPath(fileName)
  if (!target) return mediaError(404, 'Cover not found.')
  try {
    const data = await readFile(target)
    const headers = new Headers(CORS_HEADERS)
    headers.set('content-type', PLAYLIST_COVER_TYPES[extname(fileName).toLowerCase()] ?? 'application/octet-stream')
    headers.set('cache-control', 'no-store')
    return new Response(data, { status: 200, headers })
  } catch {
    return mediaError(404, 'Cover not found.')
  }
}

async function proxyRadio(request: Request, streamUrl: string): Promise<Response> {
  let target: URL
  try {
    target = new URL(streamUrl)
  } catch {
    return mediaError(400, 'Invalid radio address.')
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return mediaError(400, 'Invalid radio address.')
  }
  try {
    const stations = await getRadioStations()
    if (!stations.some((station) => station.streamUrl === streamUrl)) {
      return mediaError(403, 'This radio address is not in your station list.')
    }
  } catch {
    return mediaError(502, 'Could not read your radio stations.')
  }

  const headers: Record<string, string> = { 'User-Agent': 'Tosho/1.0' }
  const range = request.headers.get('range')
  if (range) headers.Range = range

  let upstream: Response
  try {
    upstream = await fetch(target, { method: 'GET', headers, signal: request.signal })
  } catch {
    return mediaError(502, 'Could not reach the radio station.')
  }
  if (!upstream.ok || !upstream.body) {
    return mediaError(502, 'The radio station did not answer.')
  }

  const outHeaders = new Headers(CORS_HEADERS)
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'icy-name']) {
    const value = upstream.headers.get(name)
    if (value) outHeaders.set(name, value)
  }
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders })
}

export async function handleMediaRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  let url: URL
  let id: string
  try {
    url = new URL(request.url)
    id = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
  } catch {
    return mediaError(400, 'Invalid media address.')
  }

  if (url.hostname === 'radio') {
    if (!id) return mediaError(400, 'Missing radio address.')
    return proxyRadio(request, id)
  }

  if (url.hostname === 'image') {
    if (!id) return mediaError(400, 'Missing image address.')
    return proxyImage(id)
  }

  if (url.hostname === 'playlist-cover') {
    if (!id) return mediaError(400, 'Missing cover address.')
    return servePlaylistCover(id)
  }

  if (url.hostname === 'stream' && id) {
    const local = await serveInstalled(id, request)
    if (local) return local
  }

  if (!session) return mediaError(401, 'Not signed in.')
  if (!id) return mediaError(400, 'Missing media id.')

  try {
    if (url.hostname === 'stream') {
      return await proxyMedia(session, 'stream', id, request, {
        range: request.headers.get('range'),
        method: request.method,
        signal: request.signal
      })
    }
    if (url.hostname === 'cover') {
      return await proxyMedia(session, 'cover', id, request, {
        size: url.searchParams.get('size') ?? '600',
        method: request.method,
        signal: request.signal
      })
    }
  } catch (error) {
    console.warn('Media request failed:', error)
    return mediaError(502, 'Could not load this media.')
  }

  return mediaError(404, 'Unknown media type.')
}
