import type { SongInfo } from './types'
import { fetchJson } from './http'

const USER_AGENT = 'Tosho/1.0 (song information)'
export const SONG_INFO_MISS: SongInfo = { found: false, summary: '', source: '', sourceUrl: null, imageUrl: null }

interface WikipediaSummary {
  extract?: string
  thumbnail?: { source?: string }
  content_urls?: { desktop?: { page?: string } }
}

interface WikipediaSearch {
  query?: { search?: Array<{ title?: string }> }
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ')
    .replace(/\s*-\s*(remaster(ed)?|live|radio edit|single version|album version|mono|stereo|explicit|clean|edit)\b.*$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function cleanText(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))
  return end > max * 0.5 ? cut.slice(0, end + 1).trim() : `${cut.trim()}…`
}

function primaryArtist(artist: string): string {
  const first = artist.split(/\s*(?:,|&|;|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i)[0]?.trim()
  return first || artist.trim()
}

export async function lookupSongInfo(titleInput: string, artistInput: string): Promise<SongInfo | null> {
  const title = titleInput.trim().slice(0, 200)
  const artist = artistInput.trim().slice(0, 200)
  if (!title || !artist) return SONG_INFO_MISS
  const band = primaryArtist(artist)
  const searchUrl = new URL('https://en.wikipedia.org/w/api.php')
  searchUrl.searchParams.set('action', 'query')
  searchUrl.searchParams.set('list', 'search')
  searchUrl.searchParams.set('srsearch', `"${title}" ${band} song`)
  searchUrl.searchParams.set('format', 'json')
  searchUrl.searchParams.set('srlimit', '3')
  const search = await fetchJson<WikipediaSearch>(searchUrl.toString(), {
    timeoutMs: 7000,
    headers: { 'User-Agent': USER_AGENT }
  })
  if (!search.reached) return null
  if (!search.ok || search.data === null) return null
  const candidates = search.data?.query?.search?.slice(0, 3) ?? []

  const normTitle = normalize(title)
  const normArtist = normalize(band)
  if (!normTitle || !normArtist) return SONG_INFO_MISS

  for (const candidate of candidates) {
    const pageTitle = candidate.title?.trim() ?? ''
    if (!pageTitle || /disambiguation/i.test(pageTitle)) continue
    const summary = await fetchJson<WikipediaSummary>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`,
      { timeoutMs: 7000, headers: { 'User-Agent': USER_AGENT } }
    )
    if (!summary.reached) return null
    if (!summary.ok || summary.data === null) return null
    const extract = cleanText(summary.data?.extract ?? '')
    if (!extract || extract.length < 60) continue
    if (/may refer to|can refer to/i.test(extract)) continue

    const normExtract = normalize(extract)
    const normPage = normalize(pageTitle)
    const titleMatch = normPage.includes(normTitle) || normExtract.includes(normTitle)
    const artistMatch = normExtract.includes(normArtist) || normPage.includes(normArtist)
    if (!titleMatch || !artistMatch) continue

    return {
      found: true,
      summary: clip(extract, 1500),
      source: 'Wikipedia',
      sourceUrl: summary.data?.content_urls?.desktop?.page ?? null,
      imageUrl: summary.data?.thumbnail?.source ?? null
    }
  }
  return SONG_INFO_MISS
}
