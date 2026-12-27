export type AlbumListType =
  | 'newest'
  | 'recent'
  | 'frequent'
  | 'random'
  | 'starred'
  | 'alphabeticalByName'
  | 'alphabeticalByArtist'

export interface Session {
  serverUrl: string
  username: string
}

export interface LoginInput {
  serverUrl: string
  username: string
  password: string
}

export interface Album {
  id: string
  name: string
  artist: string
  artistId: string | null
  coverArt: string | null
  songCount: number
  duration: number
  year: number | null
  genre: string | null
  starred?: boolean
}

export interface Song {
  id: string
  title: string
  album: string
  albumId: string | null
  artist: string
  artistId: string | null
  coverArt: string | null
  track: number | null
  duration: number
  year: number | null
  genre?: string | null
  starred?: boolean
  streamUrl?: string | null
  podcastId?: string
  episodeId?: string
}

export interface Artist {
  id: string
  name: string
  coverArt: string | null
  albumCount: number
  starred?: boolean
}

export interface AlbumDetail {
  album: Album
  songs: Song[]
}

export interface ArtistDetail {
  artist: Artist
  albums: Album[]
}

export interface Genre {
  name: string
  songCount: number
  albumCount: number
}

export interface Starred {
  songs: Song[]
  albums: Album[]
  artists: Artist[]
}

export interface SearchResults {
  songs: Song[]
  albums: Album[]
  artists: Artist[]
}

export interface ArtistProfile {
  name: string
  bio: string
  imageUrl: string | null
  source: string
  sourceUrl: string | null
  genres: string[]
  followers: number | null
  popularity: number | null
}

export interface SongInfo {
  found: boolean
  summary: string
  source: string
  sourceUrl: string | null
  imageUrl: string | null
}

export interface PodcastEpisode {
  id: string
  title: string
  description: string
  publishedAt: number | null
  duration: number | null
  audioUrl: string
  imageUrl: string | null
  played: boolean
  finished: boolean
  position: number
}

export interface Podcast {
  id: string
  title: string
  creator: string
  description: string
  imageUrl: string | null
  feedUrl: string
  categories: string[]
  explicit: boolean
  followed: boolean
  episodes: PodcastEpisode[]
  lastFetchedAt: number | null
}

export interface PodcastEpisodePatch {
  played?: boolean
  finished?: boolean
  position?: number
}

export interface PodcastCreator {
  id: string
  name: string
  podcastIds: string[]
  categories: string[]
  episodeCount: number
  latestPublishedAt: number | null
  newEpisodeCount: number
}

export interface RadioStation {
  id: string
  name: string
  streamUrl: string
  homePageUrl: string | null
}

export interface FolderEntry {
  id: string
  title: string
  isDir: boolean
  coverArt: string | null
  artist: string | null
  album: string | null
  songCount: number
  year: number | null
  duration: number
}

export interface FolderListing {
  id: string | null
  name: string
  entries: FolderEntry[]
}

export interface PlaylistSummary {
  id: string
  name: string
  songCount: number
  duration: number
  public: boolean
  owner: string
  coverArt: string | null
  comment: string
}

export interface PlaylistDetail {
  playlist: PlaylistSummary
  songs: Song[]
}

export type SmartField =
  | 'genre'
  | 'artist'
  | 'album'
  | 'title'
  | 'year'
  | 'duration'
  | 'plays'
  | 'skips'
  | 'score'
  | 'starred'

export type SmartOp =
  | 'contains'
  | 'notContains'
  | 'equals'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'is'

export interface SmartRule {
  id: string
  field: SmartField
  op: SmartOp
  value: string
}

export interface LocalPlaylist {
  id: string
  name: string
  description: string
  kind: 'static' | 'smart'
  songs: Song[]
  rules: SmartRule[]
  match: 'all' | 'any'
  createdAt: number
  updatedAt: number
  source: string | null
  coverArt: string | null
  serverId: string | null
}

export interface SavePlaylistInput {
  id?: string
  name: string
  description?: string
  kind: 'static' | 'smart'
  songs?: Song[]
  rules?: SmartRule[]
  match?: 'all' | 'any'
  source?: string | null
}

export interface LyricResult {
  source: string
  text: string
  synced?: boolean
}

export interface GenreProgress {
  done: number
  total: number
  matched: number
  running: boolean
}

export interface ImportResult {
  playlist: LocalPlaylist
  matched: number
  total: number
  misses: string[]
}

export interface StarInput {
  id: string
  kind: 'song' | 'album' | 'artist'
  starred: boolean
}

export type AudioPreset = 'flat' | 'bass' | 'vocal' | 'rock' | 'electronic' | 'spatial' | 'custom' | `saved:${string}`

export interface EqBands {
  low: number
  mid: number
  high: number
}

export interface SavedEqPreset extends EqBands {
  id: string
  name: string
}

export type VisualizerStyle = 'bars' | 'wave' | 'mirror' | 'radial' | 'dots' | 'rings' | 'orbit' | 'butterchurn'

export type FullscreenVisualizerStyle = 'butterchurn' | 'bars' | 'mirror' | 'radial' | 'rings' | 'orbit' | 'wave'

export type PlaybarPosition = 'bottom' | 'top' | 'left' | 'right'

export type ProgressStyle =
  | 'bar'
  | 'candle'
  | 'brew'
  | 'moon'
  | 'wand'
  | 'ember'
  | 'spider'
  | 'crystal'

export type PlaybarStyle = 'classic' | 'potions' | 'moonlit' | 'blood' | 'spellbook'

export type CatPersonalityId =
  | 'witch'
  | 'chaos'
  | 'nocturnal'
  | 'match'
  | 'opposite'
  | 'hype'
  | 'softie'
  | 'metal'
  | 'raver'
  | 'hiphop'
  | 'maestro'
  | 'cooljazz'
  | 'cowboy'
  | 'sunny'
  | 'dreamer'
  | 'punk'
  | 'funky'
  | 'global'
  | 'chiptune'
  | 'mad'

export type CatPersonalitySetting = CatPersonalityId | 'random'

export interface ThemeColors {
  bg: string
  surface: string
  surfaceSoft: string
  border: string
  text: string
  muted: string
  faint: string
  accent: string
  accentStrong: string
  accentInk: string
  danger: string
}

export interface CatThemeColors {
  fur: string
  eyes: string
  accent: string
}

export interface AppSettings {
  walkthroughDone: boolean
  consentAcceptedAt: string | null
  enableRandomMix: boolean
  enableShuffleToggle: boolean
  sleepTimerEnabled: boolean
  autoDjEnabled: boolean
  visualizerEnabled: boolean
  visualizerStyle: VisualizerStyle
  playbarPosition: PlaybarPosition
  playbarStyle: PlaybarStyle
  progressStyle: ProgressStyle
  blackCatMode: boolean
  catPersonality: CatPersonalitySetting
  catFullControl: boolean
  keyboardShortcuts: boolean
  screenReader: boolean
  reduceMotion: boolean
  highContrast: boolean
  butterchurnPreset: string
  themePreset: string
  customTheme: ThemeColors
  catTheme: string
  customCat: CatThemeColors
  catPattern: string
  flavoredHat: boolean
  flavoredCauldron: boolean
  calmMotion: boolean

  audioPreset: AudioPreset
  customEq: EqBands
  savedEqPresets: SavedEqPreset[]
  spatialAudio: boolean
  monoAudio: boolean
  outputGainDb: number
  lyricsEnabled: boolean
  lyricsProviders: string[]
  spotifyClientId: string
  spotifyClientSecret: string
  installDir: string
  backupEnabled: boolean
  scrobbleToServer: boolean
  playlistPins: string[]
  playlistOrder: string[]
  crossfadeSeconds: number
  playbackSpeed: number
  pitchSemitones: number
}

export type SettingsPatch = Partial<AppSettings>

export interface SongStat {
  plays: number
  skips: number
  earlySkips: number
  loops: number
  completions: number
  lastPlayedAt: number | null
  score: number
}

export type PlayStats = Record<string, SongStat>

export interface InstalledItem {
  songId: string
  title: string
  artist: string
  path: string
  installedAt: number
}

export interface InstallResult {
  installed: InstalledItem[]
  failed: Array<{ title: string; error: string }>
  folder: string
  cancelled?: boolean
}

export interface InstallProgress {
  done: number
  total: number
  title: string
  songId?: string
  bytesDone?: number
  bytesTotal?: number
  cancelled?: boolean
}

export interface AppPaths {
  userData: string
  installDir: string
  backupDir: string
  settingsFile: string
  playlistsFile: string
  statsFile: string
}

export interface ToshoApi {
  getSession(): Promise<Session | null>
  login(input: LoginInput): Promise<Session>
  logout(): Promise<void>
  getAlbums(type: AlbumListType): Promise<Album[]>
  getArtists(): Promise<Artist[]>
  getArtist(id: string): Promise<ArtistDetail>
  getAlbum(id: string): Promise<AlbumDetail>
  getLibrarySongs(): Promise<Song[]>
  getGenres(): Promise<Genre[]>
  getSongsByGenre(genre: string): Promise<Song[]>
  search(query: string): Promise<SearchResults>
  getStarred(): Promise<Starred>
  setStar(input: StarInput): Promise<void>
  getTasteExcluded(): Promise<string[]>
  setTasteExcluded(songId: string, excluded: boolean): Promise<string[]>
  getArtistProfile(id: string, name: string): Promise<ArtistProfile>
  getSongInfo(title: string, artist: string): Promise<SongInfo>
  openExternal(url: string): Promise<void>
  scrobble(songId: string): Promise<void>
  getRadioStations(): Promise<RadioStation[]>
  getFolders(id: string | null): Promise<FolderListing>
  getPlaylists(): Promise<PlaylistSummary[]>
  getPlaylist(id: string): Promise<PlaylistDetail>
  deleteServerPlaylist(id: string): Promise<void>
  reorderServerPlaylist(id: string, songIds: string[]): Promise<void>
  addServerPlaylistSongs(id: string, songIds: string[]): Promise<void>
  renameServerPlaylist(id: string, name: string): Promise<void>
  setServerPlaylistPublic(id: string, isPublic: boolean): Promise<void>
  getPodcasts(): Promise<Podcast[]>
  addPodcast(feedUrl: string): Promise<Podcast>
  refreshPodcast(id: string): Promise<Podcast>
  setPodcastFollowed(id: string, followed: boolean): Promise<Podcast>
  removePodcast(id: string): Promise<void>
  updatePodcastEpisode(podcastId: string, episodeId: string, patch: PodcastEpisodePatch): Promise<void>
  getLyrics(title: string, artist: string, album: string, duration?: number): Promise<LyricResult[]>
  enrichGenres(): Promise<GenreProgress>
  onGenreProgress(listener: (progress: GenreProgress) => void): () => void
  importCsv(text: string, fileName: string): Promise<ImportResult>
  importTrackList(text: string, name: string): Promise<ImportResult>
  getSettings(): Promise<AppSettings>
  saveSettings(patch: SettingsPatch): Promise<AppSettings>
  getLocalPlaylists(): Promise<LocalPlaylist[]>
  saveLocalPlaylist(input: SavePlaylistInput): Promise<LocalPlaylist>
  deleteLocalPlaylist(id: string): Promise<void>
  choosePlaylistCover(playlistId: string): Promise<LocalPlaylist | null>
  clearPlaylistCover(playlistId: string): Promise<LocalPlaylist>
  getServerPlaylistCovers(): Promise<Record<string, string>>
  chooseServerPlaylistCover(playlistId: string): Promise<Record<string, string> | null>
  clearServerPlaylistCover(playlistId: string): Promise<Record<string, string>>
  recordPlay(songId: string, completed: boolean): Promise<void>
  recordSkip(songId: string, early?: boolean): Promise<void>
  recordLoop(songId: string): Promise<void>
  getStats(): Promise<PlayStats>
  getInstalled(): Promise<InstalledItem[]>
  installSongs(songs: Song[]): Promise<InstallResult>
  uninstallSongs(songIds: string[]): Promise<InstalledItem[]>
  cancelInstall(): Promise<void>
  prefetchSong(songId: string): Promise<void>
  openInstallFolder(): Promise<void>
  chooseInstallDir(): Promise<string | null>
  getPaths(): Promise<AppPaths>
  backupNow(): Promise<string>
  resetLocalData(): Promise<void>
  onInstallProgress(listener: (progress: InstallProgress) => void): () => void
  openMiniplayer(): Promise<void>
  closeMiniplayer(): Promise<void>
  showMainWindow(): Promise<void>
  updateThumbarState(state: ThumbarState): void
  updateMiniState(state: MiniPlayerState): void
  onMiniState(listener: (state: MiniPlayerState) => void): () => void
  miniReady(): void
  sendMiniCommand(command: MiniCommand): void
  onMiniCommand(listener: (command: MiniCommand) => void): () => void
  startCast(): Promise<CastInfo>
  stopCast(): Promise<CastInfo>
  getCastInfo(): Promise<CastInfo>
  getCastConnectInfo(): Promise<CastConnectInfo>
  connectCastDevice(device: CastDevice): Promise<CastInfo>
  disconnectCastDevice(): Promise<CastInfo>
  openAudioSettings(): Promise<void>
  updateCastState(state: CastState): void
  onCastCommand(listener: (command: CastCommand) => void): () => void
}

export interface GemNotice {
  songId: string
  title: string
  artist: string
  reason: string
}

export interface CastState {
  songId: string | null
  title: string
  artist: string
  album: string
  coverArt: string | null
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  shuffleActive: boolean
  repeatMode: 'off' | 'all' | 'one'
  upNext: Array<{ title: string; artist: string; duration: number }>
  accent: string
  accentInk: string
  surface: string
  text: string
}

export type CastDeviceKind = 'tv' | 'speaker' | 'group'

export interface CastDevice {
  id: string
  name: string
  model: string
  host: string
  port: number
  kind: CastDeviceKind
}

export type CastOutputKind =
  | 'computer'
  | 'speaker'
  | 'headphones'
  | 'bluetooth'
  | 'airplay'
  | 'carplay'
  | 'other'

export interface CastOutput {
  name: string
  kind: CastOutputKind
}

export interface CastConnectInfo {
  devices: CastDevice[]
  active: CastDevice | null
  output: CastOutput
}

export interface CastInfo {
  running: boolean
  port: number
  token: string
  urls: string[]
  airplay?: boolean
  device?: CastDevice | null
  page?: boolean
}

export interface CastCommand {
  action: 'toggle' | 'next' | 'previous' | 'seek' | 'setVolume' | 'toggleShuffle' | 'cycleRepeat'
  value?: number
}

export interface MiniPlayerState {
  title: string
  artist: string
  album: string
  coverArt: string | null
  songId: string | null
  isPlaying: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  volume: number
  shuffleActive: boolean
  repeatMode: 'off' | 'all' | 'one'
  hasSong: boolean
  canShuffle: boolean
  colors: {
    bg: string
    surface: string
    border: string
    text: string
    muted: string
    accent: string
    accentStrong: string
    accentInk: string
  }
}

export interface ThumbarState {
  hasSong: boolean
  isPlaying: boolean
}

export interface MiniCommand {
  action: 'toggle' | 'next' | 'previous' | 'seek' | 'setVolume' | 'toggleShuffle' | 'cycleRepeat'
  value?: number
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string }
