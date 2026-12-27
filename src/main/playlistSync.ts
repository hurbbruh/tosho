import type { LocalPlaylist, PlaylistSummary } from '../shared/types'
import { getServerPlaylists, getSession, saveServerPlaylist, deleteServerPlaylist } from './navidrome'
import {
  clearServerPlaylistCover,
  deleteLocalPlaylist,
  getLocalPlaylists,
  setLocalPlaylistServerId
} from './store'

function linkedServerIds(exceptId?: string): Set<string> {
  return new Set(
    getLocalPlaylists()
      .filter((item) => item.id !== exceptId && item.serverId)
      .map((item) => item.serverId as string)
  )
}

function isOwnPlaylist(playlist: PlaylistSummary, username: string): boolean {
  return !playlist.owner || playlist.owner === username
}

export async function syncLocalPlaylist(
  playlistId: string,
  knownServer?: PlaylistSummary[]
): Promise<LocalPlaylist | null> {
  const session = getSession()
  if (!session) return getLocalPlaylists().find((item) => item.id === playlistId) ?? null
  const playlist = getLocalPlaylists().find((item) => item.id === playlistId)
  if (!playlist) return null
  if (playlist.kind !== 'static') return playlist

  const server = knownServer ?? (await getServerPlaylists())
  const serverIds = new Set(server.map((item) => item.id))
  let serverId = playlist.serverId && serverIds.has(playlist.serverId) ? playlist.serverId : null
  if (!serverId) {
    const linked = linkedServerIds(playlist.id)
    const match = [...server]
      .reverse()
      .find(
        (item) =>
          !linked.has(item.id) &&
          item.name === playlist.name &&
          isOwnPlaylist(item, session.username)
      )
    serverId = match?.id ?? null
  }

  const saved = await saveServerPlaylist({
    id: serverId,
    name: playlist.name,
    comment: playlist.description,
    songIds: playlist.songs.map((song) => song.id)
  })
  if (saved.id !== playlist.serverId) {
    const updated = await setLocalPlaylistServerId(playlist.id, saved.id)
    return updated ?? playlist
  }
  return playlist
}

export async function syncLocalPlaylists(): Promise<void> {
  if (!getSession()) return
  let server: PlaylistSummary[]
  try {
    server = await getServerPlaylists()
  } catch {
    return
  }
  const serverIds = new Set(server.map((item) => item.id))
  for (const playlist of getLocalPlaylists()) {
    if (playlist.kind !== 'static') continue
    if (playlist.serverId && serverIds.has(playlist.serverId)) continue
    await syncLocalPlaylist(playlist.id, server).catch(() => undefined)
  }
}

export async function deleteSyncedPlaylist(playlistId: string): Promise<void> {
  const existing = getLocalPlaylists().find((item) => item.id === playlistId)
  await deleteLocalPlaylist(playlistId)
  if (!existing?.serverId) return
  await deleteServerPlaylist(existing.serverId).catch(() => undefined)
  await clearServerPlaylistCover(existing.serverId).catch(() => undefined)
}
