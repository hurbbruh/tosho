import type { ImportResult, Song } from '../shared/types'
import { parseTrackList, scoreSearchCandidate, type TrackQuery } from '../shared/imports'
import { searchSongs } from './navidrome'
import { saveLocalPlaylist } from './store'

interface SpotifyTrack {
  name?: string
  artists?: Array<{ name?: string }>
  type?: string
}

const SPOTIFY_ID = /^[A-Za-z0-9]{1,64}$/
const SPOTIFY_API = 'https://api.spotify.com/'

function parseSpotifyUrl(input: string): { kind: 'playlist' | 'album' | 'track'; id: string } {
  const trimmed = input.trim().slice(0, 500)
  const uri = trimmed.match(/^spotify:(playlist|album|track):([A-Za-z0-9]+)/)
  if (uri && SPOTIFY_ID.test(uri[2])) return { kind: uri[1] as 'playlist' | 'album' | 'track', id: uri[2] }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error('Enter a Spotify playlist or album link.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Enter a Spotify playlist or album link.')
  }
  const parts = url.pathname.split('/').filter(Boolean)
  let kindIndex = parts.findIndex((part) => part === 'playlist' || part === 'album' || part === 'track')
  if (kindIndex < 0) {
    const userPlaylist = parts.length === 0 ? trimmed.match(/^spotify:user:[^:]+:playlist:([A-Za-z0-9]+)/) : null
    if (userPlaylist && SPOTIFY_ID.test(userPlaylist[1])) return { kind: 'playlist', id: userPlaylist[1] }
    throw new Error('Enter a Spotify playlist or album link.')
  }
  const kind = parts[kindIndex] as 'playlist' | 'album' | 'track'
  const id = parts[kindIndex + 1]?.split('?')[0] ?? ''
  if (!SPOTIFY_ID.test(id)) throw new Error('That Spotify link is not valid.')
  return { kind, id }
}

export async function spotifyToken(clientId: string, clientSecret: string): Promise<string> {
  if (!clientId.trim() || !clientSecret.trim()) {
    throw new Error('Add your Spotify Client ID and Client Secret in Settings first.')
  }
  let response: Response
  try {
    response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId.trim()}:${clientSecret.trim()}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(12_000)
    })
  } catch {
    throw new Error('Could not reach Spotify. Check your internet connection.')
  }
  if (!response.ok) {
    throw new Error('Spotify refused the login. Check your Client ID and Client Secret.')
  }
  const data = (await response.json()) as { access_token?: string }
  if (!data.access_token) throw new Error('Spotify did not return an access token.')
  return data.access_token
}

async function spotifyGet<T>(url: string, token: string): Promise<T> {
  if (!url.startsWith(SPOTIFY_API)) throw new Error('Spotify returned an unexpected link.')
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12_000)
    })
  } catch {
    throw new Error('Could not reach Spotify. Check your internet connection.')
  }
  if (!response.ok) {
    throw new Error(`Spotify answered with HTTP ${response.status}. Check the link and try again.`)
  }
  return (await response.json()) as T
}

async function collectSpotifyTracks(
  parsed: { kind: 'playlist' | 'album' | 'track'; id: string },
  token: string
): Promise<{ name: string; tracks: TrackQuery[] }> {
  const tracks: TrackQuery[] = []
  if (parsed.kind === 'playlist') {
    const info = await spotifyGet<{ name?: string }>(`https://api.spotify.com/v1/playlists/${parsed.id}`, token)
    let next: string | null = `https://api.spotify.com/v1/playlists/${parsed.id}/tracks?limit=100&fields=next,items(track(name,type,artists(name)))`
    while (next) {
      const page: {
        next?: string | null
        items?: Array<{ track?: SpotifyTrack | null }>
      } = await spotifyGet(next, token)
      for (const item of page.items ?? []) {
        const track = item.track
        if (!track || track.type === 'episode' || !track.name) continue
        const artist = (track.artists ?? []).map((a) => a.name ?? '').join(', ')
        tracks.push({ title: track.name, artist })
      }
      next = typeof page.next === 'string' && page.next.startsWith(SPOTIFY_API) ? page.next : null
    }
    return { name: info.name?.trim() || 'Spotify playlist', tracks }
  }

  if (parsed.kind === 'album') {
    const album = await spotifyGet<{
      name?: string
      artists?: Array<{ name?: string }>
      tracks?: { items?: SpotifyTrack[]; next?: string | null }
    }>(`https://api.spotify.com/v1/albums/${parsed.id}`, token)
    const artist = (album.artists ?? []).map((a) => a.name ?? '').join(', ')
    for (const track of album.tracks?.items ?? []) {
      if (track.name) tracks.push({ title: track.name, artist })
    }
    return { name: album.name?.trim() || 'Spotify album', tracks }
  }

  const track = await spotifyGet<SpotifyTrack>(`https://api.spotify.com/v1/tracks/${parsed.id}`, token)
  if (track.name) {
    tracks.push({ title: track.name, artist: (track.artists ?? []).map((a) => a.name ?? '').join(', ') })
  }
  return { name: track.name?.trim() || 'Spotify track', tracks }
}

async function matchTracks(tracks: TrackQuery[]): Promise<{ matched: Song[]; misses: string[] }> {
  const matched: Song[] = []
  const misses: string[] = []
  const seen = new Set<string>()
  for (const track of tracks) {
    if (!track.title.trim()) continue
    try {
      const candidates = await searchSongs(`${track.title} ${track.artist}`.trim(), 8)
      let best: Song | null = null
      let bestScore = 0
      for (const candidate of candidates) {
        const score = scoreSearchCandidate(candidate, track)
        if (score > bestScore) {
          best = candidate
          bestScore = score
        }
      }
      if (best && bestScore >= 3) {
        if (!seen.has(best.id)) {
          seen.add(best.id)
          matched.push(best)
        }
      } else {
        misses.push(`${track.title}${track.artist ? ` — ${track.artist}` : ''}`)
      }
    } catch {
      misses.push(`${track.title}${track.artist ? ` — ${track.artist}` : ''}`)
    }
  }
  return { matched, misses }
}

async function finishImport(
  name: string,
  tracks: TrackQuery[],
  source: string
): Promise<ImportResult> {
  if (tracks.length === 0) throw new Error('No tracks were found in that link.')
  const { matched, misses } = await matchTracks(tracks)
  const playlist = await saveLocalPlaylist({
    name,
    kind: 'static',
    songs: matched,
    rules: [],
    match: 'all',
    source
  })
  return { playlist, matched: matched.length, total: tracks.length, misses }
}

export async function importSpotify(input: {
  url: string
  clientId: string
  clientSecret: string
}): Promise<ImportResult> {
  const parsed = parseSpotifyUrl(input.url)
  const token = await spotifyToken(input.clientId, input.clientSecret)
  const { name, tracks } = await collectSpotifyTracks(parsed, token)
  return finishImport(name, tracks, 'Spotify')
}

export async function importTrackList(text: string, name: string): Promise<ImportResult> {
  if (typeof text !== 'string' || text.length > 200_000) throw new Error('That track list is too large.')
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Paste a track list first.')

  const tracks: TrackQuery[] = parseTrackList(trimmed)

  if (tracks.length === 0) throw new Error('No tracks were found in that list.')
  return finishImport((name.trim() || 'Imported playlist').slice(0, 120), tracks.slice(0, 2000), 'Text list')
}
