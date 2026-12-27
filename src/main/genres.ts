import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { GenreProgress, Song } from '../shared/types'
import { deezerGenreForSong, itunesGenresForArtist, normalizeTitle } from '../shared/genreLookup'

let cache: Record<string, string> | null = null
let running: Promise<GenreProgress> | null = null
let lastProgress: GenreProgress = { done: 0, total: 0, matched: 0, running: false }
let onProgress: ((progress: GenreProgress) => void) | null = null

function cacheFile(): string {
  return join(app.getPath('userData'), 'genres.json')
}

async function loadCache(): Promise<Record<string, string>> {
  if (cache) return cache
  try {
    const parsed = JSON.parse(await readFile(cacheFile(), 'utf8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const clean: Record<string, string> = {}
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'string' && value.trim()) clean[key] = value.trim().slice(0, 80)
      }
      cache = clean
      return cache
    }
  } catch {
  }
  cache = {}
  return cache
}

async function saveCache(): Promise<void> {
  if (!cache) return
  try {
    await mkdir(app.getPath('userData'), { recursive: true })
    await writeFile(cacheFile(), JSON.stringify(cache), { encoding: 'utf8', mode: 0o600 })
  } catch {
  }
}

export function setGenreProgressListener(listener: ((progress: GenreProgress) => void) | null): void {
  onProgress = listener
}

export function getLastGenreProgress(): GenreProgress {
  return lastProgress
}

function report(progress: GenreProgress): void {
  lastProgress = progress
  onProgress?.(progress)
}

export async function getCachedGenre(songId: string): Promise<string | null> {
  const map = await loadCache()
  return map[songId] ?? null
}

export async function applyGenreCache(songs: Song[]): Promise<Song[]> {
  const map = await loadCache()
  if (Object.keys(map).length === 0) return songs
  let changed = false
  const next = songs.map((song) => {
    if (song.genre && song.genre.trim()) return song
    const found = map[song.id]
    if (!found) return song
    changed = true
    return { ...song, genre: found }
  })
  return changed ? next : songs
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function enrichGenres(songs: Song[], force = false): Promise<GenreProgress> {
  if (running) return running
  running = (async (): Promise<GenreProgress> => {
    const map = await loadCache()
    const pending = songs.filter((song) => {
      if (song.streamUrl) return false
      if (song.genre && song.genre.trim()) return false
      if (!force && map[song.id]) return false
      return true
    })

    const total = pending.length
    let done = 0
    let matched = 0
    report({ done, total, matched, running: true })
    if (total === 0) {
      report({ done: 0, total: 0, matched: 0, running: false })
      return lastProgress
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
    report({ done, total, matched, running: true })

    let requests = 0
    for (const [artist, group] of byArtist) {
      if (requests >= 150) break
      requests += 1
      const found = await itunesGenresForArtist(artist)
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
        } else if (force) {
          delete map[song.id]
        }
        done += 1
      }
      report({ done, total, matched, running: true })
      await saveCache()
      await sleep(250)
    }

    await saveCache()
    report({ done: total, total, matched, running: false })
    return lastProgress
  })()

  try {
    return await running
  } finally {
    running = null
  }
}
