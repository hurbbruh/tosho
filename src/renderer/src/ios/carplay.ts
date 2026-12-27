import { useEffect, useRef } from 'react'
import type { LocalPlaylist, PlaylistSummary, Song } from '../../../shared/types'
import type { PlayerState, RepeatMode } from '../usePlayer'
import { coverArtUrl, playlistCoverUrl } from '../format'
import { evaluateSmartPlaylist } from '../smart'
import { onStarChanged } from '../starEvents'
import { runRemote } from '../remote'

type LibraryKind = 'liked' | 'playlist'

interface NativeCommand {
  action: string
  requestId?: string
  kind?: LibraryKind
  id?: string
  index?: number
  active?: boolean
  mode?: RepeatMode
  time?: number
}

interface ListenerHandle {
  remove: () => Promise<void>
}

interface CarPlayNativePlugin {
  updateState(options: { state: string }): Promise<void>
  deliverSongs(options: { requestId: string; songs: string }): Promise<void>
  activateSession(): Promise<void>
  addListener(eventName: string, listener: (data: NativeCommand) => void): Promise<ListenerHandle>
}

let carPlayPluginPromise: Promise<CarPlayNativePlugin> | null = null

async function carPlayPlugin(): Promise<CarPlayNativePlugin> {
  if (!carPlayPluginPromise) {
    carPlayPluginPromise = import('@capacitor/core').then(({ registerPlugin }) =>
      registerPlugin<CarPlayNativePlugin>('CarPlayPlugin')
    )
  }
  return carPlayPluginPromise
}

export async function activateCarPlaySession(): Promise<void> {
  if (!document.documentElement.classList.contains('is-ios')) return
  try {
    const plugin = await carPlayPlugin()
    await plugin.activateSession()
  } catch {
  }
}

interface CarPlaySong {
  id: string
  title: string
  artist: string
  album: string
  artwork: string | null
  duration: number
}

function cacheKey(kind: LibraryKind, id: string): string {
  return kind === 'liked' ? 'liked' : `playlist:${id}`
}

function toNativeSong(song: Song): CarPlaySong {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    artwork: song.coverArt ? coverArtUrl(song.coverArt, 300) : null,
    duration: song.duration || 0
  }
}

async function loadSongs(kind: LibraryKind, id: string, cache: Map<string, Song[]>): Promise<Song[]> {
  const key = cacheKey(kind, id)
  const hit = cache.get(key)
  if (hit) return hit
  let songs: Song[] = []
  if (kind === 'liked') {
    songs = (await window.tosho.getStarred()).songs
  } else {
    const split = id.indexOf(':')
    const scope = split >= 0 ? id.slice(0, split) : ''
    const playlistId = split >= 0 ? id.slice(split + 1) : id
    if (scope === 'local') {
      const playlist = (await window.tosho.getLocalPlaylists()).find((item) => item.id === playlistId)
      if (playlist?.kind === 'smart') {
        const [library, stats] = await Promise.all([window.tosho.getLibrarySongs(), window.tosho.getStats()])
        songs = evaluateSmartPlaylist(playlist, library, stats)
      } else {
        songs = playlist?.songs ?? []
      }
    } else {
      songs = (await window.tosho.getPlaylist(playlistId)).songs
    }
  }
  cache.set(key, songs)
  return songs
}

export function usePhoneCarPlay(
  player: PlayerState,
  localPlaylists: LocalPlaylist[],
  serverPlaylists: PlaylistSummary[],
  serverCovers: Record<string, string>
): void {
  const playerRef = useRef(player)
  playerRef.current = player
  const localRef = useRef(localPlaylists)
  localRef.current = localPlaylists
  const serverRef = useRef(serverPlaylists)
  serverRef.current = serverPlaylists
  const coversRef = useRef(serverCovers)
  coversRef.current = serverCovers
  const pluginRef = useRef<CarPlayNativePlugin | null>(null)
  const songsRef = useRef(new Map<string, Song[]>())
  const likedRef = useRef<Song[]>([])
  const pushRef = useRef<() => void>(() => undefined)

  useEffect(() => {
    if (!document.documentElement.classList.contains('is-ios')) return
    let disposed = false
    const remove: Array<() => void> = []
    const cache = songsRef.current

    const push = (): void => {
      const plugin = pluginRef.current
      if (!plugin) return
      const p = playerRef.current
      const covers = coversRef.current
      const playlists = [
        ...localRef.current.map((playlist) => ({
          key: `local:${playlist.id}`,
          name: playlist.name,
          detail: playlist.kind === 'smart' ? 'Smart playlist' : `${playlist.songs.length} songs`,
          artwork: playlist.coverArt ? playlistCoverUrl(playlist.coverArt) || null : null
        })),
        ...serverRef.current.map((playlist) => ({
          key: `server:${playlist.id}`,
          name: playlist.name,
          detail: `${playlist.songCount} songs`,
          artwork: covers[playlist.id]
            ? playlistCoverUrl(covers[playlist.id]) || null
            : playlist.coverArt
              ? coverArtUrl(playlist.coverArt, 300)
              : null
        }))
      ]
      const song = p.currentSong
      const state = {
        signedIn: true,
        likedCount: likedRef.current.length,
        playlists,
        shuffle: p.shuffleActive,
        repeat: p.repeatMode,
        isPlaying: p.isPlaying,
        hasSong: Boolean(song),
        title: song?.title ?? '',
        artist: song?.artist ?? '',
        album: song?.album ?? '',
        artwork: song?.coverArt ? coverArtUrl(song.coverArt, 512) : null,
        duration: p.duration || song?.duration || 0,
        elapsed: p.currentTime || 0,
        rate: 1,
        queueIndex: p.index,
        queueCount: p.queue.length
      }
      plugin.updateState({ state: JSON.stringify(state) }).catch(() => undefined)
    }
    pushRef.current = push

    const refreshLiked = async (): Promise<void> => {
      try {
        const starred = await window.tosho.getStarred()
        if (disposed) return
        likedRef.current = starred.songs
        cache.set('liked', starred.songs)
        push()
      } catch {
      }
    }

    const runCommand = async (command: NativeCommand): Promise<void> => {
      if (command.action === 'connected') {
        void refreshLiked()
        push()
        return
      }
      if (command.action === 'loadSongs' && command.requestId && command.kind) {
        let payload = '[]'
        try {
          const songs = await loadSongs(command.kind, command.id ?? '', cache)
          payload = JSON.stringify(songs.map(toNativeSong))
        } catch {
          payload = '[]'
        }
        if (disposed) return
        await pluginRef.current
          ?.deliverSongs({ requestId: command.requestId, songs: payload })
          .catch(() => undefined)
        return
      }
      if (command.action === 'play' && command.kind) {
        try {
          const songs = await loadSongs(command.kind, command.id ?? '', cache)
          if (disposed || songs.length === 0) return
          const index = Math.min(Math.max(Math.trunc(Number(command.index) || 0), 0), songs.length - 1)
          playerRef.current.start(songs, index)
        } catch {
        }
        return
      }
      if (command.action === 'play') {
        runRemote('play', () => playerRef.current.play())
        return
      }
      if (command.action === 'pause') {
        runRemote('pause', () => playerRef.current.pause())
        return
      }
      if (command.action === 'toggle') {
        runRemote('toggle', () => playerRef.current.toggle())
        return
      }
      if (command.action === 'next') {
        runRemote('next', () => playerRef.current.next())
        return
      }
      if (command.action === 'previous') {
        runRemote('prev', () => playerRef.current.previous())
        return
      }
      if (command.action === 'seek' && typeof command.time === 'number') {
        runRemote('seekto', () => playerRef.current.seek(Number(command.time)))
        return
      }
      if (command.action === 'seekBy' && typeof command.time === 'number') {
        const offset = Number(command.time)
        runRemote(offset < 0 ? 'seekbackward' : 'seekforward', () => {
          const p = playerRef.current
          p.seek(Math.max(0, p.currentTime + offset))
        })
        return
      }
      if (command.action === 'setShuffle') playerRef.current.setShuffle(Boolean(command.active))
      else if (command.action === 'setRepeat' && command.mode) playerRef.current.setRepeat(command.mode)
    }

    const offStar = onStarChanged(() => {
      void refreshLiked()
    })
    remove.push(offStar)

    const start = async (): Promise<void> => {
      const plugin = await carPlayPlugin()
      if (disposed) return
      pluginRef.current = plugin
      const commandHandle = await plugin.addListener('command', (command) => {
        void runCommand(command)
      })
      if (disposed) {
        void commandHandle.remove()
        return
      }
      remove.push(() => void commandHandle.remove())
      push()
      void refreshLiked()
    }
    void start().catch(() => undefined)

    return () => {
      disposed = true
      pluginRef.current = null
      pushRef.current = () => undefined
      for (const off of remove) off()
    }
  }, [])

  useEffect(() => {
    const cache = songsRef.current
    for (const key of [...cache.keys()]) {
      if (key !== 'liked') cache.delete(key)
    }
    pushRef.current()
  }, [localPlaylists, serverPlaylists, serverCovers])

  const positionSecond = Math.floor(player.currentTime)
  useEffect(() => {
    pushRef.current()
  }, [
    player.shuffleActive,
    player.repeatMode,
    player.isPlaying,
    player.currentSong?.id,
    player.duration,
    player.index,
    player.queue.length,
    positionSecond
  ])
}
