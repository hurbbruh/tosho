import { contextBridge, ipcRenderer } from 'electron'
import type {
  AlbumListType,
  CastCommand,
  CastDevice,
  CastState,
  GenreProgress,
  InstallProgress,
  IpcResult,
  LoginInput,
  MiniCommand,
  MiniPlayerState,
  SettingsPatch,
  StarInput,
  ThumbarState,
  ToshoApi
} from '../shared/types'

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  if (!result.ok) throw new Error(result.error)
  return result.data
}

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: unknown, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: ToshoApi = {
  getSession: () => invoke('tosho:getSession'),
  login: (input: LoginInput) => invoke('tosho:login', input),
  logout: () => invoke('tosho:logout'),
  getAlbums: (type: AlbumListType) => invoke('tosho:getAlbums', type),
  getArtists: () => invoke('tosho:getArtists'),
  getArtist: (id: string) => invoke('tosho:getArtist', id),
  getAlbum: (id: string) => invoke('tosho:getAlbum', id),
  getLibrarySongs: () => invoke('tosho:getLibrarySongs'),
  getGenres: () => invoke('tosho:getGenres'),
  getSongsByGenre: (genre: string) => invoke('tosho:getSongsByGenre', genre),
  search: (query: string) => invoke('tosho:search', query),
  getStarred: () => invoke('tosho:getStarred'),
  setStar: (input: StarInput) => invoke('tosho:setStar', input),
  getTasteExcluded: () => invoke('tosho:getTasteExcluded'),
  setTasteExcluded: (songId: string, excluded: boolean) =>
    invoke('tosho:setTasteExcluded', songId, excluded),
  getArtistProfile: (id: string, name: string) => invoke('tosho:getArtistProfile', id, name),
  getSongInfo: (title: string, artist: string) => invoke('tosho:getSongInfo', title, artist),
  openExternal: (url: string) => invoke('tosho:openExternal', url),
  scrobble: (songId: string) => invoke('tosho:scrobble', songId),
  getRadioStations: () => invoke('tosho:getRadioStations'),
  getFolders: (id: string | null) => invoke('tosho:getFolders', id),
  getPlaylists: () => invoke('tosho:getPlaylists'),
  getPlaylist: (id: string) => invoke('tosho:getPlaylist', id),
  deleteServerPlaylist: (id: string) => invoke('tosho:deleteServerPlaylist', id),
  reorderServerPlaylist: (id: string, songIds: string[]) => invoke('tosho:reorderServerPlaylist', id, songIds),
  addServerPlaylistSongs: (id: string, songIds: string[]) =>
    invoke('tosho:addServerPlaylistSongs', id, songIds),
  renameServerPlaylist: (id: string, name: string) => invoke('tosho:renameServerPlaylist', id, name),
  setServerPlaylistPublic: (id: string, isPublic: boolean) =>
    invoke('tosho:setServerPlaylistPublic', id, isPublic),
  getPodcasts: () => invoke('tosho:getPodcasts'),
  addPodcast: (feedUrl: string) => invoke('tosho:addPodcast', feedUrl),
  refreshPodcast: (id: string) => invoke('tosho:refreshPodcast', id),
  setPodcastFollowed: (id: string, followed: boolean) => invoke('tosho:setPodcastFollowed', id, followed),
  removePodcast: (id: string) => invoke('tosho:removePodcast', id),
  updatePodcastEpisode: (podcastId: string, episodeId: string, patch) =>
    invoke('tosho:updatePodcastEpisode', podcastId, episodeId, patch),
  getLyrics: (title: string, artist: string, album: string, duration?: number) =>
    invoke('tosho:getLyrics', title, artist, album, duration),
  enrichGenres: () => invoke('tosho:enrichGenres'),
  onGenreProgress: (listener: (progress: GenreProgress) => void) =>
    subscribe('tosho:genreProgress', listener),
  importCsv: (text: string, fileName: string) => invoke('tosho:importCsv', text, fileName),
  importTrackList: (text: string, name: string) => invoke('tosho:importTrackList', text, name),
  getSettings: () => invoke('tosho:getSettings'),
  saveSettings: (patch: SettingsPatch) => invoke('tosho:saveSettings', patch),
  getLocalPlaylists: () => invoke('tosho:getLocalPlaylists'),
  saveLocalPlaylist: (input) => invoke('tosho:saveLocalPlaylist', input),
  deleteLocalPlaylist: (id: string) => invoke('tosho:deleteLocalPlaylist', id),
  choosePlaylistCover: (playlistId: string) => invoke('tosho:choosePlaylistCover', playlistId),
  clearPlaylistCover: (playlistId: string) => invoke('tosho:clearPlaylistCover', playlistId),
  getServerPlaylistCovers: () => invoke('tosho:getServerPlaylistCovers'),
  chooseServerPlaylistCover: (playlistId: string) => invoke('tosho:chooseServerPlaylistCover', playlistId),
  clearServerPlaylistCover: (playlistId: string) => invoke('tosho:clearServerPlaylistCover', playlistId),
  recordPlay: (songId: string, completed: boolean) => invoke('tosho:recordPlay', songId, completed),
  recordSkip: (songId: string, early?: boolean) => invoke('tosho:recordSkip', songId, early),
  recordLoop: (songId: string) => invoke('tosho:recordLoop', songId),
  getStats: () => invoke('tosho:getStats'),
  getInstalled: () => invoke('tosho:getInstalled'),
  installSongs: (songs) => invoke('tosho:installSongs', songs),
  uninstallSongs: (songIds: string[]) => invoke('tosho:uninstallSongs', songIds),
  cancelInstall: () => invoke('tosho:cancelInstall'),
  prefetchSong: (songId: string) => invoke('tosho:prefetchSong', songId),
  openInstallFolder: () => invoke('tosho:openInstallFolder'),
  chooseInstallDir: () => invoke('tosho:chooseInstallDir'),
  getPaths: () => invoke('tosho:getPaths'),
  backupNow: () => invoke('tosho:backupNow'),
  resetLocalData: () => invoke('tosho:resetLocalData'),
  onInstallProgress: (listener: (progress: InstallProgress) => void) =>
    subscribe('tosho:installProgress', listener),
  openMiniplayer: () => invoke('tosho:openMiniplayer'),
  closeMiniplayer: () => invoke('tosho:closeMiniplayer'),
  showMainWindow: () => invoke('tosho:showMainWindow'),
  updateThumbarState: (state: ThumbarState) => ipcRenderer.send('tosho:updateThumbarState', state),
  updateMiniState: (state: MiniPlayerState) => ipcRenderer.send('tosho:updateMiniState', state),
  onMiniState: (listener: (state: MiniPlayerState) => void) => subscribe('tosho:miniState', listener),
  miniReady: () => ipcRenderer.send('tosho:miniReady'),
  sendMiniCommand: (command: MiniCommand) => ipcRenderer.send('tosho:miniCommand', command),
  onMiniCommand: (listener: (command: MiniCommand) => void) => subscribe('tosho:miniCommand', listener),
  startCast: () => invoke('tosho:startCast'),
  stopCast: () => invoke('tosho:stopCast'),
  getCastInfo: () => invoke('tosho:getCastInfo'),
  getCastConnectInfo: () => invoke('tosho:getCastConnectInfo'),
  connectCastDevice: (device: CastDevice) => invoke('tosho:connectCastDevice', device),
  disconnectCastDevice: () => invoke('tosho:disconnectCastDevice'),
  openAudioSettings: () => invoke('tosho:openAudioSettings'),
  updateCastState: (state: CastState) => ipcRenderer.send('tosho:updateCastState', state),
  onCastCommand: (listener: (command: CastCommand) => void) => subscribe('tosho:castCommand', listener)
}

contextBridge.exposeInMainWorld('tosho', api)
