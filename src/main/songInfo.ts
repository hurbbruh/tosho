import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SongInfo } from '../shared/types'
import { SONG_INFO_MISS, lookupSongInfo } from '../shared/songInfoLookup'

let cache: Record<string, SongInfo> | null = null

function cacheFile(): string {
  return join(app.getPath('userData'), 'song-info.json')
}

async function loadCache(): Promise<Record<string, SongInfo>> {
  if (cache) return cache
  try {
    const parsed = JSON.parse(await readFile(cacheFile(), 'utf8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const clean: Record<string, SongInfo> = {}
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue
        const item = value as Partial<SongInfo>
        if (typeof item.summary !== 'string') continue
        clean[key] = {
          found: Boolean(item.found) && Boolean(item.summary.trim()),
          summary: typeof item.summary === 'string' ? item.summary.slice(0, 2000) : '',
          source: typeof item.source === 'string' ? item.source.slice(0, 60) : '',
          sourceUrl: typeof item.sourceUrl === 'string' ? item.sourceUrl : null,
          imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : null
        }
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

function cacheKey(title: string, artist: string): string {
  return `${artist.trim().toLowerCase()}|${title.trim().toLowerCase()}`
}

export async function getSongInfo(input: { title: string; artist: string }): Promise<SongInfo> {
  const title = input.title.trim().slice(0, 200)
  const artist = input.artist.trim().slice(0, 200)
  if (!title || !artist) return SONG_INFO_MISS
  const map = await loadCache()
  const key = cacheKey(title, artist)
  const hit = map[key]
  if (hit) return hit
  const result = await lookupSongInfo(title, artist)
  if (result === null) return SONG_INFO_MISS
  map[key] = result
  await saveCache()
  return result
}
