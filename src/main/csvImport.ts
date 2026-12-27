import type { ImportResult } from '../shared/types'
import { matchLibraryTracks, parseCsvTracks } from '../shared/imports'
import { getLibrarySongs } from './navidrome'
import { saveLocalPlaylist } from './store'

export async function importCsv(text: string, fileName: string): Promise<ImportResult> {
  if (typeof text !== 'string' || text.length > 3_000_000) throw new Error('That CSV file is too large.')
  if (!text.trim()) throw new Error('The CSV file is empty.')
  const tracks = parseCsvTracks(text).slice(0, 5000)
  if (tracks.length === 0) throw new Error('No songs were found in that CSV file. It needs a title and artist column.')

  const library = await getLibrarySongs()
  const { matched, matchedCount, total, misses } = matchLibraryTracks(tracks, library)

  const baseName = (fileName || '').replace(/\.csv$/i, '').trim() || 'Imported playlist'
  const name = baseName.slice(0, 120)
  const playlist = await saveLocalPlaylist({
    name,
    description:
      misses.length > 0
        ? `Imported from CSV. ${misses.length} ${misses.length === 1 ? 'song is' : 'songs are'} not on the server.`
        : 'Imported from CSV. Every song was found on the server.',
    kind: 'static',
    songs: matched,
    rules: [],
    match: 'all',
    source: 'CSV import'
  })
  return { playlist, matched: matchedCount, total, misses }
}
