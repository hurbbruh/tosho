import type { ArtistProfile } from './types'
import { fetchJson, fetchText } from './http'

const USER_AGENT = 'Tosho/1.0 (artist information)'

export interface SpotifyArtistData {
  name?: string
  images?: Array<{ url?: string; width?: number; height?: number }>
  genres?: string[]
  followers?: { total?: number }
  popularity?: number
  external_urls?: { spotify?: string }
}

interface SpotifyArtistSearch {
  artists?: { items?: SpotifyArtistData[] }
}

export interface WikipediaSummaryData {
  extract?: string
  thumbnail?: { source?: string }
  content_urls?: { desktop?: { page?: string } }
}

interface WikipediaSearch {
  query?: { search?: Array<{ title?: string }> }
}

export async function fetchSpotifyArtist(
  name: string,
  clientId: string,
  clientSecret: string
): Promise<SpotifyArtistData | null> {
  if (!name.trim() || !clientId.trim() || !clientSecret.trim()) return null
  try {
    const credentials = `${clientId.trim()}:${clientSecret.trim()}`
    let basic = ''
    try {
      const bytes = new TextEncoder().encode(credentials)
      let binary = ''
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
      basic = btoa(binary)
    } catch {
      basic = ''
    }
    if (!basic) return null
    const tokenResponse = await fetchText('https://accounts.spotify.com/api/token', {
      method: 'POST',
      timeoutMs: 12_000,
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    })
    if (!tokenResponse.ok) return null
    let token = ''
    try {
      token = ((JSON.parse(tokenResponse.text) as { access_token?: string }).access_token ?? '').trim()
    } catch {
      token = ''
    }
    if (!token) return null
    const url = new URL('https://api.spotify.com/v1/search')
    url.searchParams.set('q', name)
    url.searchParams.set('type', 'artist')
    url.searchParams.set('limit', '1')
    const data = await fetchJson<SpotifyArtistSearch>(url.toString(), {
      timeoutMs: 12_000,
      headers: { 'User-Agent': USER_AGENT, Authorization: `Bearer ${token}` }
    })
    if (data.reached && !data.ok) return null
    return data.data?.artists?.items?.[0] ?? null
  } catch {
    return null
  }
}

export async function fetchWikipediaArtistSummary(name: string): Promise<WikipediaSummaryData | null> {
  if (!name.trim()) return null
  const direct = await fetchJson<WikipediaSummaryData>(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`,
    { timeoutMs: 8000, headers: { 'User-Agent': USER_AGENT } }
  )
  if (direct.data?.extract) return direct.data

  const searchUrl = new URL('https://en.wikipedia.org/w/api.php')
  searchUrl.searchParams.set('action', 'query')
  searchUrl.searchParams.set('list', 'search')
  searchUrl.searchParams.set('srsearch', `${name} band`)
  searchUrl.searchParams.set('format', 'json')
  searchUrl.searchParams.set('srlimit', '1')
  const search = await fetchJson<WikipediaSearch>(searchUrl.toString(), {
    timeoutMs: 8000,
    headers: { 'User-Agent': USER_AGENT }
  })
  const title = search.data?.query?.search?.[0]?.title
  if (!title) return null
  const result = await fetchJson<WikipediaSummaryData>(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    { timeoutMs: 8000, headers: { 'User-Agent': USER_AGENT } }
  )
  return result.data?.extract ? result.data : null
}

export function cleanBio(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export interface ServerArtistInfo {
  biography?: string
  imageUrl?: string | null
  externalUrl?: string | null
  name?: string
}

export function composeArtistProfile(input: {
  name: string
  spotify: SpotifyArtistData | null
  wiki: WikipediaSummaryData | null
  server: ServerArtistInfo | null
}): ArtistProfile {
  const name = input.name.trim()
  const spotify = input.spotify
  const wiki = input.wiki
  const server = input.server

  const spotifyImage =
    spotify?.images?.find((image) => image.url)?.url ?? spotify?.images?.[spotify.images.length - 1]?.url ?? null
  const serverImage = server?.imageUrl && /^https?:\/\//i.test(server.imageUrl) ? server.imageUrl : null
  const wikiImage = wiki?.thumbnail?.source && /^https?:\/\//i.test(wiki.thumbnail.source) ? wiki.thumbnail.source : null
  const imageUrl = spotifyImage ?? serverImage ?? wikiImage

  const wikiBio = wiki?.extract?.trim() ?? ''
  const serverBio = server?.biography ? cleanBio(server.biography) : ''
  const bio = wikiBio || serverBio

  const sources: string[] = []
  if (spotify) sources.push('Spotify')
  if (wikiBio) sources.push('Wikipedia')
  if (serverBio && serverBio !== wikiBio) sources.push('Last.fm via Navidrome')

  const serverUrl = server?.externalUrl && /^https?:\/\//i.test(server.externalUrl) ? server.externalUrl : null
  const spotifyUrl =
    spotify?.external_urls?.spotify && /^https?:\/\//i.test(spotify.external_urls.spotify)
      ? spotify.external_urls.spotify
      : null
  const wikiUrl =
    wiki?.content_urls?.desktop?.page && /^https?:\/\//i.test(wiki.content_urls.desktop.page)
      ? wiki.content_urls.desktop.page
      : null
  return {
    name: spotify?.name?.trim() || name,
    bio,
    imageUrl,
    source: sources.length > 0 ? sources.join(' · ') : 'Navidrome',
    sourceUrl: spotifyUrl ?? wikiUrl ?? serverUrl ?? null,
    genres: spotify?.genres ?? [],
    followers: typeof spotify?.followers?.total === 'number' ? spotify.followers.total : null,
    popularity: typeof spotify?.popularity === 'number' ? spotify.popularity : null
  }
}
