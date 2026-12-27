import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, protocol, shell } from 'electron'
import type { NativeImage } from 'electron'
import { existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  AlbumListType,
  AppSettings,
  CastDevice,
  CastState,
  MiniCommand,
  MiniPlayerState,
  ImportResult,
  InstallProgress,
  InstallResult,
  InstalledItem,
  IpcResult,
  LocalPlaylist,
  LoginInput,
  PlayStats,
  Podcast,
  SavePlaylistInput,
  SettingsPatch,
  Song,
  StarInput,
  ThumbarState
} from '../shared/types'
import { THUMBAR_ICONS } from './thumbarIcons'
import { getArtistProfile } from './artist'
import {
  addPodcast,
  getPodcasts,
  initPodcasts,
  refreshPodcast,
  removePodcast,
  setPodcastFollowed,
  updatePodcastEpisode
} from './podcasts'
import { getSongInfo } from './songInfo'
import { fetchLyrics } from './lyrics'
import {
  addServerPlaylistSongs,
  deleteServerPlaylist,
  downloadSong,
  getAlbum,
  getAlbums,
  getArtist,
  getArtists,
  getFolders,
  getGenres,
  getLibrarySongs,
  getRadioStations,
  getServerPlaylist,
  getServerPlaylists,
  getSession,
  getSongsByGenre,
  getStarred,
  handleMediaRequest,
  initSession,
  login,
  logout,
  prefetchStream,
  renameServerPlaylist,
  reorderServerPlaylist,
  scrobble,
  searchLibrary,
  setServerPlaylistPublic,
  setStar
} from './navidrome'
import {
  applyGenreCache,
  enrichGenres,
  getLastGenreProgress,
  setGenreProgressListener
} from './genres'
import { importCsv } from './csvImport'
import { importTrackList } from './spotify'
import { deleteSyncedPlaylist, syncLocalPlaylist, syncLocalPlaylists } from './playlistSync'
import { recordDownloadedSong, removeDownloadedSong } from './downloadMeta'
import { connectCastDevice, getCastConnectInfo, getCastInfo, startCast, stopCast, updateCastState } from './cast'
import {
  addInstalled,
  backupNow,
  clearPlaylistCover,
  clearServerPlaylistCover,
  getInstalled,
  getLocalPlaylists,
  getPaths,
  getServerPlaylistCovers,
  getSettings,
  getStats,
  getTasteExcluded,
  initStore,
  recordLoop,
  recordPlay,
  recordSkip,
  removeInstalled,
  resetLocalData,
  saveLocalPlaylist,
  saveSettings,
  setPlaylistCover,
  setServerPlaylistCover,
  setTasteExcluded
} from './store'

if (process.env.TOSHO_USER_DATA_DIR) {
  app.setPath('userData', process.env.TOSHO_USER_DATA_DIR)
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'tosho',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
])

async function wrap<T>(action: () => Promise<T> | T): Promise<IpcResult<T>> {
  try {
    return { ok: true, data: await action() }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Something went wrong.'
    }
  }
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') throw new Error(message)
  return value
}

function requireSongs(value: unknown): Song[] {
  if (!Array.isArray(value)) throw new Error('Missing tracks.')
  return value.filter(
    (item): item is Song =>
      Boolean(item) && typeof item === 'object' && typeof (item as Song).id === 'string'
  )
}

function sendInstallProgress(progress: InstallProgress): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('tosho:installProgress', progress)
  }
}

interface ActiveInstall {
  cancelled: boolean
  controller: AbortController
  files: string[]
  folder: string
}

let activeInstall: ActiveInstall | null = null

function registerIpcHandlers(): void {
  ipcMain.handle('tosho:getSession', () => wrap(() => getSession()))

  ipcMain.handle('tosho:login', (_event, input: unknown) =>
    wrap(() => {
      if (!input || typeof input !== 'object') throw new Error('Enter your server details.')
      const candidate = input as Partial<LoginInput>
      if (
        typeof candidate.serverUrl !== 'string' ||
        typeof candidate.username !== 'string' ||
        typeof candidate.password !== 'string'
      ) {
        throw new Error('Enter your server details.')
      }
      return login({
        serverUrl: candidate.serverUrl,
        username: candidate.username,
        password: candidate.password
      })
    }).then(async (result) => {
      if (result.ok) void syncLocalPlaylists().catch(() => undefined)
      return result
    })
  )

  ipcMain.handle('tosho:logout', () => wrap(() => logout()))

  ipcMain.handle('tosho:getGenreProgress', () => wrap(() => getLastGenreProgress()))

  ipcMain.handle('tosho:getAlbums', (_event, type: unknown) =>
    wrap(() => {
      if (typeof type !== 'string') throw new Error('Unknown album list.')
      return getAlbums(type as AlbumListType)
    })
  )

  ipcMain.handle('tosho:getArtists', () => wrap(() => getArtists()))

  ipcMain.handle('tosho:getArtist', (_event, id: unknown) =>
    wrap(() => getArtist(requireString(id, 'Missing artist id.')))
  )

  ipcMain.handle('tosho:getAlbum', (_event, id: unknown) =>
    wrap(async () => {
      const detail = await getAlbum(requireString(id, 'Missing album id.'))
      return { ...detail, songs: await applyGenreCache(detail.songs) }
    })
  )

  ipcMain.handle('tosho:getLibrarySongs', () =>
    wrap(async () => applyGenreCache(await getLibrarySongs()))
  )

  ipcMain.handle('tosho:search', (_event, query: unknown) =>
    wrap(async () => {
      const text = typeof query === 'string' ? query : ''
      const result = await searchLibrary(text)
      return { ...result, songs: await applyGenreCache(result.songs) }
    })
  )

  ipcMain.handle('tosho:enrichGenres', () =>
    wrap(async () => {
      let songs: Song[] = []
      try {
        songs = await getLibrarySongs()
      } catch {
        songs = []
      }
      return enrichGenres(songs)
    })
  )

  ipcMain.handle('tosho:getGenres', () => wrap(() => getGenres()))

  ipcMain.handle('tosho:getSongsByGenre', (_event, genre: unknown) =>
    wrap(() => getSongsByGenre(requireString(genre, 'Missing genre.')))
  )

  ipcMain.handle('tosho:getStarred', () =>
    wrap(async () => {
      const starred = await getStarred()
      return { ...starred, songs: await applyGenreCache(starred.songs) }
    })
  )

  ipcMain.handle('tosho:getTasteExcluded', () => wrap(() => getTasteExcluded()))

  ipcMain.handle('tosho:setTasteExcluded', (_event, songId: unknown, excluded: unknown) =>
    wrap(() => setTasteExcluded(requireString(songId, 'Missing track id.'), Boolean(excluded)))
  )

  ipcMain.handle('tosho:setStar', (_event, input: unknown) =>
    wrap(() => {
      if (!input || typeof input !== 'object') throw new Error('Missing favorite details.')
      const candidate = input as Partial<StarInput>
      if (
        typeof candidate.id !== 'string' ||
        (candidate.kind !== 'song' && candidate.kind !== 'album' && candidate.kind !== 'artist') ||
        typeof candidate.starred !== 'boolean'
      ) {
        throw new Error('Missing favorite details.')
      }
      return setStar({ id: candidate.id, kind: candidate.kind, starred: candidate.starred })
    })
  )

  ipcMain.handle('tosho:getArtistProfile', (_event, id: unknown, name: unknown) =>
    wrap(() => {
      const settings = getSettings()
      return getArtistProfile({
        id: typeof id === 'string' ? id : '',
        name: requireString(name, 'Missing artist name.'),
        clientId: settings.spotifyClientId,
        clientSecret: settings.spotifyClientSecret
      })
    })
  )

  ipcMain.handle('tosho:getSongInfo', (_event, title: unknown, artist: unknown) =>
    wrap(() =>
      getSongInfo({
        title: requireString(title, 'Missing song title.'),
        artist: requireString(artist, 'Missing artist name.')
      })
    )
  )

  ipcMain.handle('tosho:openExternal', (_event, url: unknown) =>
    wrap(async () => {
      const target = requireString(url, 'Missing link.')
      let parsed: URL
      try {
        parsed = new URL(target)
      } catch {
        throw new Error('Only web links can be opened.')
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only web links can be opened.')
      }
      await shell.openExternal(parsed.toString())
    })
  )

  ipcMain.handle('tosho:getRadioStations', () => wrap(() => getRadioStations()))

  ipcMain.handle('tosho:getFolders', (_event, id: unknown) =>
    wrap(() => {
      if (id !== null && typeof id !== 'string') throw new Error('Missing folder id.')
      return getFolders(id)
    })
  )

  ipcMain.handle('tosho:getPlaylists', () =>
    wrap(async () => {
      await syncLocalPlaylists().catch(() => undefined)
      const linked = new Set(
        getLocalPlaylists()
          .map((item) => item.serverId)
          .filter((id): id is string => Boolean(id))
      )
      return (await getServerPlaylists()).filter((item) => !linked.has(item.id))
    })
  )

  ipcMain.handle('tosho:getPlaylist', (_event, id: unknown) =>
    wrap(async () => {
      const detail = await getServerPlaylist(requireString(id, 'Missing playlist id.'))
      return { ...detail, songs: await applyGenreCache(detail.songs) }
    })
  )

  ipcMain.handle('tosho:deleteServerPlaylist', (_event, id: unknown) =>
    wrap(async () => {
      const playlistId = requireString(id, 'Missing playlist id.')
      await deleteServerPlaylist(playlistId)
      await clearServerPlaylistCover(playlistId).catch(() => undefined)
    })
  )

  ipcMain.handle(
    'tosho:getLyrics',
    (_event, title: unknown, artist: unknown, album: unknown, duration: unknown) =>
      wrap(async () => {
        const settings = getSettings()
        if (!settings.lyricsEnabled) return []
        return fetchLyrics({
          title: requireString(title, 'Missing track title.'),
          artist: typeof artist === 'string' ? artist : '',
          album: typeof album === 'string' ? album : '',
          duration: typeof duration === 'number' && Number.isFinite(duration) ? duration : undefined,
          enabled: settings.lyricsProviders
        })
      })
  )

  ipcMain.handle('tosho:importCsv', (_event, text: unknown, fileName: unknown) =>
    wrap<ImportResult>(async () => {
      const result = await importCsv(
        requireString(text, 'Choose a CSV file first.'),
        typeof fileName === 'string' ? fileName : ''
      )
      await syncLocalPlaylist(result.playlist.id).catch(() => undefined)
      return {
        ...result,
        playlist: getLocalPlaylists().find((item) => item.id === result.playlist.id) ?? result.playlist
      }
    })
  )

  ipcMain.handle('tosho:importTrackList', (_event, text: unknown, name: unknown) =>
    wrap<ImportResult>(async () => {
      const result = await importTrackList(
        requireString(text, 'Paste a track list first.'),
        typeof name === 'string' ? name : ''
      )
      await syncLocalPlaylist(result.playlist.id).catch(() => undefined)
      return {
        ...result,
        playlist: getLocalPlaylists().find((item) => item.id === result.playlist.id) ?? result.playlist
      }
    })
  )

  ipcMain.handle('tosho:getSettings', () => wrap(() => getSettings()))

  ipcMain.handle('tosho:saveSettings', (_event, patch: unknown) =>
    wrap<AppSettings>(() => {
      if (!patch || typeof patch !== 'object') throw new Error('Missing settings.')
      return saveSettings(patch as SettingsPatch)
    })
  )

  ipcMain.handle('tosho:getLocalPlaylists', () => wrap(() => getLocalPlaylists()))

  ipcMain.handle('tosho:saveLocalPlaylist', (_event, input: unknown) =>
    wrap<LocalPlaylist>(async () => {
      if (!input || typeof input !== 'object') throw new Error('Missing playlist details.')
      const candidate = input as Partial<SavePlaylistInput>
      if (typeof candidate.name !== 'string') throw new Error('Give the playlist a name.')
      if (candidate.kind !== 'static' && candidate.kind !== 'smart') throw new Error('Unknown playlist type.')
      const saved = await saveLocalPlaylist({
        id: typeof candidate.id === 'string' ? candidate.id : undefined,
        name: candidate.name,
        description: typeof candidate.description === 'string' ? candidate.description : undefined,
        kind: candidate.kind,
        songs: Array.isArray(candidate.songs) ? candidate.songs : undefined,
        rules: Array.isArray(candidate.rules) ? candidate.rules : undefined,
        match: candidate.match === 'any' ? 'any' : candidate.match === 'all' ? 'all' : undefined,
        source: typeof candidate.source === 'string' ? candidate.source : undefined
      })
      if (saved.kind !== 'static' || !getSession()) return saved
      try {
        return (await syncLocalPlaylist(saved.id)) ?? saved
      } catch {
        return saved
      }
    })
  )

  ipcMain.handle('tosho:deleteLocalPlaylist', (_event, id: unknown) =>
    wrap(() => deleteSyncedPlaylist(requireString(id, 'Missing playlist id.')))
  )

  ipcMain.handle('tosho:choosePlaylistCover', (_event, id: unknown) =>
    wrap<LocalPlaylist | null>(async () => {
      const playlistId = requireString(id, 'Missing playlist id.')
      const result = await dialog.showOpenDialog({
        title: 'Choose a playlist picture',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'] }]
      })
      if (result.canceled || result.filePaths.length === 0) return null
      return setPlaylistCover(playlistId, result.filePaths[0])
    })
  )

  ipcMain.handle('tosho:clearPlaylistCover', (_event, id: unknown) =>
    wrap<LocalPlaylist>(() => clearPlaylistCover(requireString(id, 'Missing playlist id.')))
  )

  ipcMain.handle('tosho:reorderServerPlaylist', (_event, id: unknown, songIds: unknown) =>
    wrap(() => {
      const playlistId = requireString(id, 'Missing playlist id.')
      if (!Array.isArray(songIds)) throw new Error('Missing song order.')
      const ids = songIds
        .filter((item): item is string => typeof item === 'string' && item.length > 0)
        .slice(0, 50000)
      if (ids.length === 0) throw new Error('A playlist needs at least one song.')
      return reorderServerPlaylist(playlistId, ids)
    })
  )

  ipcMain.handle('tosho:addServerPlaylistSongs', (_event, id: unknown, songIds: unknown) =>
    wrap(() => {
      const playlistId = requireString(id, 'Missing playlist id.')
      if (!Array.isArray(songIds)) throw new Error('Missing tracks.')
      const ids = songIds
        .filter((item): item is string => typeof item === 'string' && item.length > 0)
        .slice(0, 5000)
      return addServerPlaylistSongs(playlistId, ids)
    })
  )

  ipcMain.handle('tosho:setServerPlaylistPublic', (_event, id: unknown, isPublic: unknown) =>
    wrap(() => {
      const playlistId = requireString(id, 'Missing playlist id.')
      if (typeof isPublic !== 'boolean') throw new Error('Missing playlist visibility.')
      return setServerPlaylistPublic(playlistId, isPublic)
    })
  )

  ipcMain.handle('tosho:renameServerPlaylist', (_event, id: unknown, name: unknown) =>
    wrap(() => {
      const playlistId = requireString(id, 'Missing playlist id.')
      const nextName = requireString(name, 'Give the playlist a name.').trim().slice(0, 120)
      if (!nextName) throw new Error('Give the playlist a name.')
      return renameServerPlaylist(playlistId, nextName)
    })
  )

  ipcMain.handle('tosho:getPodcasts', () => wrap(() => getPodcasts()))

  ipcMain.handle('tosho:addPodcast', (_event, feedUrl: unknown) =>
    wrap<Podcast>(() => addPodcast(requireString(feedUrl, 'Enter a podcast feed address.').slice(0, 2000)))
  )

  ipcMain.handle('tosho:refreshPodcast', (_event, id: unknown) =>
    wrap<Podcast>(() => refreshPodcast(requireString(id, 'Missing podcast id.')))
  )

  ipcMain.handle('tosho:setPodcastFollowed', (_event, id: unknown, followed: unknown) =>
    wrap<Podcast>(() => setPodcastFollowed(requireString(id, 'Missing podcast id.'), Boolean(followed)))
  )

  ipcMain.handle('tosho:removePodcast', (_event, id: unknown) =>
    wrap(() => removePodcast(requireString(id, 'Missing podcast id.')))
  )

  ipcMain.handle(
    'tosho:updatePodcastEpisode',
    (_event, podcastId: unknown, episodeId: unknown, patch: unknown) =>
      wrap(() => {
        const safePatch =
          patch && typeof patch === 'object' ? (patch as { played?: unknown; finished?: unknown; position?: unknown }) : {}
        return updatePodcastEpisode(
          requireString(podcastId, 'Missing podcast id.'),
          requireString(episodeId, 'Missing episode id.'),
          {
            played: typeof safePatch.played === 'boolean' ? safePatch.played : undefined,
            finished: typeof safePatch.finished === 'boolean' ? safePatch.finished : undefined,
            position: typeof safePatch.position === 'number' ? safePatch.position : undefined
          }
        )
      })
  )

  ipcMain.handle('tosho:getServerPlaylistCovers', () => wrap(() => getServerPlaylistCovers()))

  ipcMain.handle('tosho:chooseServerPlaylistCover', (_event, id: unknown) =>
    wrap<Record<string, string> | null>(async () => {
      const playlistId = requireString(id, 'Missing playlist id.')
      const result = await dialog.showOpenDialog({
        title: 'Choose a playlist picture',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'] }]
      })
      if (result.canceled || result.filePaths.length === 0) return null
      return setServerPlaylistCover(playlistId, result.filePaths[0])
    })
  )

  ipcMain.handle('tosho:clearServerPlaylistCover', (_event, id: unknown) =>
    wrap<Record<string, string>>(() => clearServerPlaylistCover(requireString(id, 'Missing playlist id.')))
  )

  ipcMain.handle('tosho:recordPlay', (_event, songId: unknown, completed: unknown) =>
    wrap(() => recordPlay(requireString(songId, 'Missing track id.'), Boolean(completed)))
  )

  ipcMain.handle('tosho:recordSkip', (_event, songId: unknown, early: unknown) =>
    wrap(() => recordSkip(requireString(songId, 'Missing track id.'), Boolean(early)))
  )

  ipcMain.handle('tosho:recordLoop', (_event, songId: unknown) =>
    wrap(() => recordLoop(requireString(songId, 'Missing track id.')))
  )

  ipcMain.handle('tosho:getStats', () => wrap<PlayStats>(() => getStats()))

  ipcMain.handle('tosho:getInstalled', () => wrap(() => getInstalled()))

  ipcMain.handle('tosho:installSongs', (_event, input: unknown) =>
    wrap<InstallResult>(async () => {
      const songs = requireSongs(input)
      if (songs.length === 0) throw new Error('Choose at least one track or album.')
      if (activeInstall) throw new Error('Another install is still running. Wait for it to finish or cancel it.')
      const folder = getPaths().installDir
      const job: ActiveInstall = { cancelled: false, controller: new AbortController(), files: [], folder }
      activeInstall = job
      const installed: InstalledItem[] = []
      const failed: InstallResult['failed'] = []
      const alreadyInstalled = new Map(getInstalled().map((item) => [item.songId, item]))
      const staleFiles: string[] = []
      let done = 0
      try {
        for (const song of songs) {
          if (job.cancelled) break
          sendInstallProgress({ done, total: songs.length, title: song.title, songId: song.id, bytesDone: 0 })
          if (song.streamUrl) {
            failed.push({ title: song.title, error: 'Radio streams cannot be saved.' })
          } else {
            try {
              let lastEmit = 0
              const path = await downloadSong(song, folder, job.controller.signal, (received, totalBytes) => {
                const now = Date.now()
                const finished = Boolean(totalBytes && received >= totalBytes)
                if (!finished && now - lastEmit < 120) return
                lastEmit = now
                sendInstallProgress({
                  done,
                  total: songs.length,
                  title: song.title,
                  songId: song.id,
                  bytesDone: received,
                  bytesTotal: totalBytes ?? undefined
                })
              })
              const old = alreadyInstalled.get(song.id)
              if (old && old.path !== path) staleFiles.push(old.path)
              job.files.push(path)
              await recordDownloadedSong(song, folder, getSettings()).catch(() => undefined)
              installed.push({
                songId: song.id,
                title: song.title,
                artist: song.artist,
                path,
                installedAt: Date.now()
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
          sendInstallProgress({ done, total: songs.length, title: song.title, songId: song.id })
        }
        if (job.cancelled) {
          await Promise.all(job.files.map((file) => rm(file, { force: true }).catch(() => undefined)))
          sendInstallProgress({ done, total: songs.length, title: '', cancelled: true })
          return { installed: [], failed, folder, cancelled: true }
        }
        await addInstalled(installed)
        await Promise.all(staleFiles.map((file) => rm(file, { force: true }).catch(() => undefined)))
        sendInstallProgress({ done: songs.length, total: songs.length, title: '' })
        return { installed, failed, folder }
      } finally {
        activeInstall = null
      }
    })
  )

  ipcMain.handle('tosho:uninstallSongs', (_event, input: unknown) =>
    wrap<InstalledItem[]>(async () => {
      if (!Array.isArray(input)) throw new Error('Missing tracks.')
      const ids = input.filter((item): item is string => typeof item === 'string' && item.length > 0)
      if (ids.length === 0) return []
      const removed = await removeInstalled(ids)
      await removeDownloadedSong(ids, getPaths().installDir).catch(() => undefined)
      return removed
    })
  )

  ipcMain.handle('tosho:cancelInstall', () =>
    wrap(() => {
      if (activeInstall) {
        activeInstall.cancelled = true
        activeInstall.controller.abort()
      }
    })
  )

  ipcMain.handle('tosho:prefetchSong', (_event, songId: unknown) =>
    wrap(() => prefetchStream(requireString(songId, 'Missing track id.')))
  )

  ipcMain.handle('tosho:openInstallFolder', () =>
    wrap(async () => {
      const folder = getPaths().installDir
      await shell.openPath(folder)
    })
  )

  ipcMain.handle('tosho:chooseInstallDir', () =>
    wrap(async () => {
      const result = await dialog.showOpenDialog({
        title: 'Choose a folder for installed music and data',
        defaultPath: getPaths().installDir,
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) return null
      const chosen = result.filePaths[0]
      await saveSettings({ installDir: chosen })
      return chosen
    })
  )

  ipcMain.handle('tosho:getPaths', () => wrap(() => getPaths()))

  ipcMain.handle('tosho:backupNow', () => wrap(() => backupNow()))

  ipcMain.handle('tosho:resetLocalData', () =>
    wrap(async () => {
      await resetLocalData()
      await logout().catch(() => undefined)
    })
  )

  ipcMain.handle('tosho:scrobble', (_event, songId: unknown) =>
    wrap(() => scrobble(typeof songId === 'string' ? songId : ''))
  )

  ipcMain.handle('tosho:openMiniplayer', () =>
    wrap(() => {
      openMiniplayerWindow()
    })
  )

  ipcMain.handle('tosho:closeMiniplayer', () =>
    wrap(() => {
      if (miniWindow && !miniWindow.isDestroyed()) miniWindow.close()
    })
  )

  ipcMain.handle('tosho:showMainWindow', () =>
    wrap(() => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow()
        return
      }
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
      if (miniWindow && !miniWindow.isDestroyed()) {
        miniWindow.setAlwaysOnTop(true)
        miniWindow.showInactive()
      }
    })
  )

  ipcMain.on('tosho:miniReady', (event) => {
    if (lastMiniState && !event.sender.isDestroyed()) {
      event.sender.send('tosho:miniState', lastMiniState)
    }
  })

  ipcMain.on('tosho:updateThumbarState', (_event, state: unknown) => {
    if (!state || typeof state !== 'object') return
    const next = state as Partial<ThumbarState>
    lastThumbarState = { hasSong: Boolean(next.hasSong), isPlaying: Boolean(next.isPlaying) }
    if (!updateThumbarButtons()) armThumbarRetry()
  })

  ipcMain.on('tosho:updateMiniState', (_event, state: unknown) => {
    if (!state || typeof state !== 'object') return
    lastMiniState = state as MiniPlayerState
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.webContents.send('tosho:miniState', lastMiniState)
    }
  })

  ipcMain.on('tosho:miniCommand', (_event, command: unknown) => {
    if (!command || typeof command !== 'object') return
    sendMiniCommandToMain(command as MiniCommand)
  })

  ipcMain.handle('tosho:getCastInfo', () => wrap(() => getCastInfo()))

  ipcMain.handle('tosho:getCastConnectInfo', () => wrap(() => getCastConnectInfo()))

  ipcMain.handle('tosho:startCast', () =>
    wrap(() => startCast(() => BrowserWindow.getAllWindows().filter((window) => window !== miniWindow)))
  )

  ipcMain.handle('tosho:connectCastDevice', (_event, device: unknown) =>
    wrap(() => {
      if (!device || typeof device !== 'object') throw new Error('Choose a TV to connect.')
      const value = device as Partial<CastDevice>
      const host = typeof value.host === 'string' ? value.host.trim() : ''
      const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim() : host
      if (!host) throw new Error('This TV has no network address.')
      const port = typeof value.port === 'number' && Number.isFinite(value.port) ? value.port : 8009
      const kind = value.kind === 'speaker' || value.kind === 'group' ? value.kind : 'tv'
      const clean: CastDevice = {
        id: typeof value.id === 'string' && value.id ? value.id : host,
        name,
        model: typeof value.model === 'string' ? value.model : '',
        host,
        port,
        kind
      }
      return connectCastDevice(clean, () => BrowserWindow.getAllWindows().filter((window) => window !== miniWindow))
    })
  )

  ipcMain.handle('tosho:disconnectCastDevice', () => wrap(() => stopCast()))

  ipcMain.handle('tosho:stopCast', () => wrap(() => stopCast()))

  ipcMain.handle('tosho:openAudioSettings', () =>
    wrap(async () => {
      if (process.platform === 'win32') await shell.openExternal('ms-settings:sound')
    })
  )

  ipcMain.on('tosho:updateCastState', (_event, state: unknown) => {
    if (!state || typeof state !== 'object') return
    updateCastState(state as CastState)
  })
}

function windowIconPath(): string | undefined {
  if (process.platform === 'darwin') return undefined
  if (app.isPackaged) {
    if (process.platform === 'win32') {
      const ico = join(process.resourcesPath, 'icon.ico')
      if (existsSync(ico)) return ico
    }
    return join(process.resourcesPath, 'icon.png')
  }
  if (process.platform === 'win32') {
    const ico = join(__dirname, '../../build/icon.ico')
    if (existsSync(ico)) return ico
  }
  return join(__dirname, '../../build/icon.png')
}

const TOSHO_APP_ID = 'app.tosho.desktop'
const APP_USER_MODEL_ID = app.isPackaged ? TOSHO_APP_ID : `${TOSHO_APP_ID}.dev`
app.setAppUserModelId(APP_USER_MODEL_ID)

let mainWindow: BrowserWindow | null = null
let miniWindow: BrowserWindow | null = null
let lastMiniState: MiniPlayerState | null = null
let lastThumbarState: ThumbarState = { hasSong: false, isPlaying: false }
let thumbarKey = ''
let thumbarRetryTimer: ReturnType<typeof setTimeout> | null = null
let thumbarReadyTimer: ReturnType<typeof setTimeout> | null = null
let thumbarReady = false
const thumbarIconCache = new Map<keyof typeof THUMBAR_ICONS, NativeImage>()
const THUMBAR_RETRY_DELAYS = [80, 240, 600, 1500]

function sendMiniCommandToMain(command: MiniCommand): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('tosho:miniCommand', command)
}

function thumbarIcon(name: keyof typeof THUMBAR_ICONS): NativeImage {
  const cached = thumbarIconCache.get(name)
  if (cached) return cached
  const image = nativeImage.createEmpty()
  for (const rep of THUMBAR_ICONS[name]) {
    const part = nativeImage.createFromDataURL(rep.dataUrl)
    if (!part.isEmpty()) image.addRepresentation({ scaleFactor: rep.scaleFactor, buffer: part.toPNG() })
  }
  thumbarIconCache.set(name, image)
  return image
}

function clearThumbarRetry(): void {
  if (thumbarRetryTimer) {
    clearTimeout(thumbarRetryTimer)
    thumbarRetryTimer = null
  }
}

function updateThumbarButtons(force = false): boolean {
  if (process.platform !== 'win32') return false
  const win = mainWindow
  if (!win || win.isDestroyed() || !thumbarReady || !win.isVisible()) return false
  const key = `${lastThumbarState.hasSong ? 1 : 0}|${lastThumbarState.isPlaying ? 1 : 0}`
  if (!force && key === thumbarKey) return true
  const enabled = lastThumbarState.hasSong
  const playing = lastThumbarState.isPlaying
  const flags: Array<'disabled'> = enabled ? [] : ['disabled']
  const added = win.setThumbarButtons([
    {
      tooltip: 'Rewind (previous track)',
      icon: thumbarIcon('previous'),
      flags,
      click: () => sendMiniCommandToMain({ action: 'previous' })
    },
    {
      tooltip: playing ? 'Pause' : 'Play',
      icon: thumbarIcon(playing ? 'pause' : 'play'),
      flags,
      click: () => sendMiniCommandToMain({ action: 'toggle' })
    },
    {
      tooltip: 'Skip (next track)',
      icon: thumbarIcon('next'),
      flags,
      click: () => sendMiniCommandToMain({ action: 'next' })
    }
  ])
  if (added) {
    thumbarKey = key
    clearThumbarRetry()
  }
  return added
}

function scheduleThumbarReady(): void {
  clearThumbarRetry()
  if (thumbarReadyTimer) {
    clearTimeout(thumbarReadyTimer)
    thumbarReadyTimer = null
  }
  thumbarReady = false
  if (process.platform !== 'win32') return
  const win = mainWindow
  if (!win || win.isDestroyed()) return
  thumbarReadyTimer = setTimeout(() => {
    thumbarReadyTimer = null
    if (win.isDestroyed() || !win.isVisible()) return
    thumbarReady = true
    armThumbarRetry()
  }, 800)
}

function armThumbarRetry(): void {
  clearThumbarRetry()
  const win = mainWindow
  if (process.platform !== 'win32' || !thumbarReady || !win || win.isDestroyed()) return
  let attempt = 0
  const run = (): void => {
    thumbarRetryTimer = null
    if (win.isDestroyed()) return
    if (updateThumbarButtons(true)) return
    if (attempt >= THUMBAR_RETRY_DELAYS.length) return
    thumbarRetryTimer = setTimeout(run, THUMBAR_RETRY_DELAYS[attempt++])
  }
  run()
}

function openMiniplayerWindow(): void {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.show()
    miniWindow.focus()
    return
  }
  const mini = new BrowserWindow({
    width: 380,
    height: 140,
    minWidth: 250,
    minHeight: 96,
    maxWidth: 1000,
    maxHeight: 760,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    show: false,
    title: 'tosho mini',
    backgroundColor: '#0f0b16',
    icon: windowIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  })
  mini.setMenuBarVisibility(false)
  mini.once('ready-to-show', () => mini.show())
  mini.on('closed', () => {
    if (miniWindow === mini) miniWindow = null
  })
  mini.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) void mini.loadURL(`${devUrl}?mini=1`)
  else void mini.loadFile(join(__dirname, '../renderer/index.html'), { query: { mini: '1' } })
  miniWindow = mini
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'tosho',
    backgroundColor: '#0f0b16',
    autoHideMenuBar: true,
    icon: windowIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  })

  const currentMain = mainWindow
  thumbarKey = ''
  if (process.platform === 'win32') {
    const icon = windowIconPath()
    currentMain.setAppDetails({
      appId: APP_USER_MODEL_ID,
      relaunchCommand: app.getPath('exe'),
      relaunchDisplayName: 'Tosho',
      ...(icon ? { appIconPath: icon, appIconIndex: 0 } : {})
    })
  }
  thumbarReady = false
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
    scheduleThumbarReady()
  })
  mainWindow.on('show', () => scheduleThumbarReady())
  mainWindow.on('restore', () => scheduleThumbarReady())
  mainWindow.on('closed', () => {
    clearThumbarRetry()
    if (thumbarReadyTimer) {
      clearTimeout(thumbarReadyTimer)
      thumbarReadyTimer = null
    }
    thumbarReady = false
    if (miniWindow && !miniWindow.isDestroyed()) miniWindow.close()
    miniWindow = null
    if (mainWindow === currentMain) mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-attach-webview', (event) => event.preventDefault())

  const devUrl = process.env.ELECTRON_RENDERER_URL
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (devUrl && url.startsWith(devUrl)) return
    event.preventDefault()
  })

  if (devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  if (app.isPackaged) Menu.setApplicationMenu(null)

  await initStore()
  await initPodcasts()
  await initSession()
  void syncLocalPlaylists().catch(() => undefined)
  setGenreProgressListener((progress) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('tosho:genreProgress', progress)
    }
  })
  registerIpcHandlers()
  protocol.handle('tosho', handleMediaRequest)

  const { session: electronSession } = await import('electron')
  electronSession.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false)
  })
  electronSession.defaultSession.setPermissionCheckHandler(() => false)

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
