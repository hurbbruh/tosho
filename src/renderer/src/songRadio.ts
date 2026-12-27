import type { Song } from '../../shared/types'

function genreKey(genre: string | null | undefined): string {
  const value = (genre ?? '').trim().toLowerCase()
  if (!value) return ''
  return value.split('/')[0].trim()
}

export async function buildSongRadio(song: Song): Promise<Song[]> {
  let library: Song[] = []
  try {
    library = await window.tosho.getLibrarySongs()
  } catch {
    return song.streamUrl ? [] : [song]
  }
  const rest = library.filter((item) => !item.streamUrl && item.id !== song.id)
  if (rest.length === 0) return song.streamUrl ? [] : [song]

  const artist = song.artist.trim().toLowerCase()
  const genre = genreKey(song.genre)
  const matches = rest.filter((item) => {
    if (artist && item.artist.trim().toLowerCase() === artist) return true
    const key = genreKey(item.genre)
    return Boolean(genre) && key === genre
  })
  const matchIds = new Set(matches.map((item) => item.id))
  const others = rest.filter((item) => !matchIds.has(item.id))

  const pool = [...matches.slice(0, 40), ...others.slice(0, Math.max(0, 30 - Math.min(matches.length, 40)))]
  return pool.length > 0 ? pool : [song]
}
