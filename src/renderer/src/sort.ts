import type { PlayStats, Song } from '../../shared/types'
import { songWeight } from './weight'

export type SongSortKey =
  | 'default'
  | 'weight'
  | 'title'
  | 'artist'
  | 'genre'
  | 'album'
  | 'duration'
  | 'year'
  | 'plays'

export type SortDir = 'asc' | 'desc'

export interface SongSortState {
  key: SongSortKey
  dir: SortDir
}

export const SONG_SORT_OPTIONS: Array<{ key: SongSortKey; label: string }> = [
  { key: 'default', label: 'Default' },
  { key: 'weight', label: 'Weight' },
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'genre', label: 'Genre' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Playtime' },
  { key: 'year', label: 'Year' },
  { key: 'plays', label: 'Plays' }
]

export const DEFAULT_SONG_SORT: SongSortState = { key: 'default', dir: 'asc' }

export function defaultDirFor(key: SongSortKey): SortDir {
  return key === 'weight' || key === 'duration' || key === 'year' || key === 'plays' ? 'desc' : 'asc'
}

function text(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

export function sortSongs(songs: Song[], sort: SongSortState, stats: PlayStats): Song[] {
  if (sort.key === 'default') return songs
  const sign = sort.dir === 'asc' ? 1 : -1
  const list = [...songs]
  const byTitle = (a: Song, b: Song): number => text(a.title).localeCompare(text(b.title))

  list.sort((a, b) => {
    let diff = 0
    switch (sort.key) {
      case 'weight':
        diff = songWeight(a, stats[a.id]) - songWeight(b, stats[b.id])
        break
      case 'title':
        diff = byTitle(a, b)
        break
      case 'artist':
        diff =
          text(a.artist).localeCompare(text(b.artist)) ||
          text(a.album).localeCompare(text(b.album)) ||
          (a.track ?? 0) - (b.track ?? 0)
        break
      case 'genre':
        diff =
          text(a.genre).localeCompare(text(b.genre)) ||
          text(a.artist).localeCompare(text(b.artist)) ||
          byTitle(a, b)
        break
      case 'album':
        diff =
          text(a.album).localeCompare(text(b.album)) ||
          (a.track ?? 0) - (b.track ?? 0) ||
          byTitle(a, b)
        break
      case 'duration':
        diff = (a.duration || 0) - (b.duration || 0)
        break
      case 'year':
        diff = (a.year ?? 0) - (b.year ?? 0)
        break
      case 'plays':
        diff = (stats[a.id]?.plays ?? 0) - (stats[b.id]?.plays ?? 0)
        break
    }
    if (diff !== 0) return diff * sign
    return byTitle(a, b)
  })

  return list
}
