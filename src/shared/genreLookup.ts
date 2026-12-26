import { fetchJson } from './http'

function normalizeTitle(input: string): string {
  return input
    .toLowerCase()
    .replace(/\(feat\.?[^)]*\)|\[feat\.?[^\]]*\]/g, '')
    .replace(/\((feat|with|ft)\.[^)]*\)/g, '')
    .replace(/\b(feat\.?|featuring|ft\.?)\s+.+$/g, '')
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit|single version|album version|mono|stereo|explicit|clean).*$/g, '')
    .replace(/\((remaster(ed)?|live|radio edit|single version|album version|mono|stereo|explicit|clean)[^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

interface ItunesTrack {
  trackName?: string
  artistName?: string
  primaryGenreName?: string
  collectionName?: string
}

function normalizeGenre(value: string): string {
  const trimmed = value.trim()
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return ''
  return trimmed.replace(/\s*\/\s*/g, ' / ')
}

export async function itunesGenresForArtist(artist: string): Promise<Array<{ title: string; genre: string }>> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=song&limit=200&country=US`
  const response = await fetchJson<{ results?: ItunesTrack[] }>(url, {
    timeoutMs: 9000,
    headers: { 'User-Agent': 'Tosho/1.0' }
  })
  const data = response.data
  if (!data || !Array.isArray(data.results)) return []
  const wantedArtist = artist.toLowerCase().trim()
  const out: Array<{ title: string; genre: string }> = []
  for (const item of data.results) {
    if (!item.trackName || !item.primaryGenreName) continue
    const itemArtist = (item.artistName ?? '').toLowerCase()
    if (wantedArtist && !itemArtist.includes(wantedArtist) && !wantedArtist.includes(itemArtist)) continue
    const genre = normalizeGenre(item.primaryGenreName)
    if (!genre) continue
    out.push({ title: item.trackName, genre })
  }
  return out
}

export async function deezerGenreForSong(title: string, artist: string): Promise<string> {
  const search = await fetchJson<{ data?: Array<{ album?: { id?: number } }> }>(
    `https://api.deezer.com/search?q=${encodeURIComponent(`track:"${title}" artist:"${artist}"`)}&limit=1`,
    { timeoutMs: 9000, headers: { 'User-Agent': 'Tosho/1.0' } }
  )
  const albumId = search.data?.data?.[0]?.album?.id
  if (!albumId) return ''
  const album = await fetchJson<{ genres?: { data?: Array<{ name?: string }> }; genre_id?: number }>(
    `https://api.deezer.com/album/${albumId}`,
    { timeoutMs: 9000, headers: { 'User-Agent': 'Tosho/1.0' } }
  )
  const name = album.data?.genres?.data?.[0]?.name
  return name ? normalizeGenre(name) : ''
}

export { normalizeTitle, normalizeGenre }
