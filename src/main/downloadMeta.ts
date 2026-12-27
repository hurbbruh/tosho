import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppSettings, ArtistProfile, LyricResult, Song } from '../shared/types'
import { getArtistProfile } from './artist'
import { fetchLyrics } from './lyrics'
import { getCachedGenre } from './genres'

export interface DownloadedSongMeta {
  songId: string
  title: string
  artist: string
  artistId: string | null
  album: string
  albumId: string | null
  year: number | null
  track: number | null
  duration: number
  genre: string | null
  lyrics: LyricResult | null
  updatedAt: number
}

export interface DownloadedArtistMeta {
  key: string
  artistId: string | null
  name: string
  profile: ArtistProfile | null
  updatedAt: number
}

export interface DownloadMetaIndex {
  version: 1
  songs: Record<string, DownloadedSongMeta>
  artists: Record<string, DownloadedArtistMeta>
}

function emptyIndex(): DownloadMetaIndex {
  return { version: 1, songs: {}, artists: {} }
}

function metaFile(dir: string): string {
  return join(dir, 'tosho-metadata.json')
}

export async function loadDownloadMeta(dir: string): Promise<DownloadMetaIndex> {
  try {
    const parsed = JSON.parse(await readFile(metaFile(dir), 'utf8')) as Partial<DownloadMetaIndex> | null
    if (parsed && parsed.version === 1 && parsed.songs && parsed.artists) {
      return {
        version: 1,
        songs: typeof parsed.songs === 'object' ? parsed.songs : {},
        artists: typeof parsed.artists === 'object' ? parsed.artists : {}
      }
    }
  } catch {
  }
  return emptyIndex()
}

async function saveDownloadMeta(dir: string, index: DownloadMetaIndex): Promise<void> {
  await mkdir(dir, { recursive: true })
  const sortRecord = <T>(record: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {}
    for (const key of Object.keys(record).sort()) out[key] = record[key]
    return out
  }
  const stable: DownloadMetaIndex = {
    version: 1,
    songs: sortRecord(index.songs),
    artists: sortRecord(index.artists)
  }
  await writeFile(metaFile(dir), JSON.stringify(stable, null, 2), { encoding: 'utf8' })
}

function artistKey(song: Song): string {
  const id = (song.artistId ?? '').trim()
  if (id) return `id:${id}`
  return `name:${song.artist.trim().toLowerCase()}`
}

function bestLyrics(results: LyricResult[]): LyricResult | null {
  if (results.length === 0) return null
  const synced = results.find((item) => item.synced && item.text.trim())
  return synced ?? results.find((item) => item.text.trim()) ?? null
}

export async function recordDownloadedSong(
  song: Song,
  dir: string,
  settings: AppSettings
): Promise<void> {
  const index = await loadDownloadMeta(dir)
  const existingSong = index.songs[song.id]

  let genre = (song.genre ?? '').trim() || null
  if (!genre) {
    genre = (await getCachedGenre(song.id)) ?? null
  }
  if (!genre && existingSong?.genre) genre = existingSong.genre

  let lyrics = existingSong?.lyrics ?? null
  if (!song.streamUrl && settings.lyricsEnabled) {
    try {
      const query = {
        title: song.title,
        artist: song.artist,
        album: song.album,
        duration: song.duration || undefined,
        enabled: settings.lyricsProviders
      }
      const found = bestLyrics(await fetchLyrics(query))
      if (found) lyrics = found
    } catch {
    }
  }

  index.songs[song.id] = {
    songId: song.id,
    title: song.title,
    artist: song.artist,
    artistId: song.artistId,
    album: song.album,
    albumId: song.albumId,
    year: song.year,
    track: song.track,
    duration: song.duration,
    genre,
    lyrics,
    updatedAt: Date.now()
  }

  const key = artistKey(song)
  const existingArtist = index.artists[key]
  if (!existingArtist?.profile?.bio) {
    let profile: ArtistProfile | null = existingArtist?.profile ?? null
    try {
      profile = await getArtistProfile({
        id: song.artistId ?? '',
        name: song.artist,
        clientId: settings.spotifyClientId,
        clientSecret: settings.spotifyClientSecret
      })
    } catch {
    }
    index.artists[key] = {
      key,
      artistId: song.artistId,
      name: song.artist,
      profile,
      updatedAt: Date.now()
    }
  }

  await saveDownloadMeta(dir, index)
}

export async function removeDownloadedSong(songIds: string[], dir: string): Promise<void> {
  const index = await loadDownloadMeta(dir)
  let changed = false
  for (const id of songIds) {
    if (index.songs[id]) {
      delete index.songs[id]
      changed = true
    }
  }
  if (changed) await saveDownloadMeta(dir, index)
}
