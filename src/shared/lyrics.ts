import type { LyricResult } from './types'
import { fetchText } from './http'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

export interface LyricQuery {
  title: string
  artist: string
  album: string
  duration?: number
  enabled: string[]
}

interface ProviderLyrics {
  text: string
  synced?: boolean
}

interface Provider {
  id: string
  label: string
  fetch(query: LyricQuery): Promise<string | ProviderLyrics | null>
}

const PROVIDER_LABELS: Record<string, string> = {
  lrclib: 'LRCLIB',
  lyricsovh: 'Lyrics.ovh',
  genius: 'Genius',
  musixmatch: 'Musixmatch',
  azlyrics: 'AZLyrics',
  letras: 'Letras.mus.br'
}

function codePointText(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return ''
  if (code >= 0xd800 && code <= 0xdfff) return ''
  return String.fromCodePoint(code)
}

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => codePointText(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, num: string) => codePointText(Number(num)))
}

function stripHtml(input: string): string {
  return decodeEntities(
    input
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h\d)>/gi, '\n')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function getText(url: string, timeoutMs = 9000): Promise<string | null> {
  const response = await fetchText(url, {
    timeoutMs,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/json;q=0.9,*/*;q=0.8'
    }
  })
  if (!response.ok) return null
  return response.text
}

function cleanText(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (trimmed.split('\n').length < 3 && trimmed.length < 80) return null
  return trimmed
}

const providers: Provider[] = [
  {
    id: 'lrclib',
    label: PROVIDER_LABELS.lrclib,
    async fetch({ title, artist, album, duration }) {
      interface LrclibItem {
        plainLyrics?: string | null
        syncedLyrics?: string | null
        albumName?: string | null
        duration?: number | null
      }
      const search = async (withAlbum: boolean): Promise<LrclibItem[]> => {
        const url = new URL('https://lrclib.net/api/search')
        url.searchParams.set('track_name', title)
        url.searchParams.set('artist_name', artist)
        if (withAlbum && album) url.searchParams.set('album_name', album)
        const text = await getText(url.toString())
        if (!text) return []
        try {
          const parsed = JSON.parse(text) as unknown
          return Array.isArray(parsed) ? (parsed as LrclibItem[]) : []
        } catch {
          return []
        }
      }
      const score = (item: LrclibItem, withAlbum: boolean): number => {
        let value = 0
        if (withAlbum && album && item.albumName) {
          const a = item.albumName.toLowerCase().trim()
          const b = album.toLowerCase().trim()
          if (a === b) value += 4
          else if (a.includes(b) || b.includes(a)) value += 2
        }
        if (duration && duration > 0 && typeof item.duration === 'number' && item.duration > 0) {
          const diff = Math.abs(item.duration - duration)
          if (diff <= 2) value += 6
          else if (diff <= 5) value += 3
          else if (diff <= 10) value += 0
          else value -= 4
        }
        return value
      }
      const pick = (items: LrclibItem[], withAlbum: boolean): string | null => {
        const timed = items
          .filter((item) => item.syncedLyrics && /\[\d{1,3}:\d{2}/.test(item.syncedLyrics))
          .sort((a, b) => score(b, withAlbum) - score(a, withAlbum))
        if (timed.length > 0) return (timed[0].syncedLyrics as string).trim()
        return null
      }

      let items = await search(true)
      let timed = pick(items, true)
      if (!timed && album) {
        items = await search(false)
        timed = pick(items, false)
      }
      if (timed) return { text: timed, synced: true }
      for (const item of items) {
        const plain = item.plainLyrics
        if (plain && plain.trim()) return plain.trim()
      }
      return null
    }
  },
  {
    id: 'lyricsovh',
    label: PROVIDER_LABELS.lyricsovh,
    async fetch({ title, artist }) {
      const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`
      const text = await getText(url)
      if (!text) return null
      try {
        const data = JSON.parse(text) as { lyrics?: string }
        return cleanText(data.lyrics ?? '')
      } catch {
        return null
      }
    }
  },
  {
    id: 'genius',
    label: PROVIDER_LABELS.genius,
    async fetch({ title, artist }) {
      const searchUrl = `https://genius.com/api/search/multi?per_page=3&q=${encodeURIComponent(`${title} ${artist}`)}`
      const search = await getText(searchUrl)
      if (!search) return null
      let songUrl: string | null = null
      try {
        const data = JSON.parse(search) as {
          response?: { sections?: Array<{ hits?: Array<{ result?: { url?: string } }> }> }
        }
        for (const section of data.response?.sections ?? []) {
          for (const hit of section.hits ?? []) {
            if (hit.result?.url) {
              songUrl = hit.result.url
              break
            }
          }
          if (songUrl) break
        }
      } catch {
        return null
      }
      if (!songUrl) return null
      const page = await getText(songUrl)
      if (!page) return null
      const chunks: string[] = []
      const pattern = /<div[^>]*data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/gi
      let match: RegExpExecArray | null
      while ((match = pattern.exec(page)) !== null) {
        chunks.push(stripHtml(match[1]))
      }
      if (chunks.length === 0) return null
      return cleanText(
        decodeEntities(
          chunks
            .join('\n')
            .replace(/\[(Verse|Chorus|Pre-Chorus|Bridge|Intro|Outro|Hook)[^\]]*\]/gi, '')
            .replace(/\n{3,}/g, '\n\n')
        )
      )
    }
  },
  {
    id: 'musixmatch',
    label: PROVIDER_LABELS.musixmatch,
    async fetch({ title, artist }) {
      const search = await getText(
        `https://www.musixmatch.com/search/${encodeURIComponent(`${title} ${artist}`)}/tracks`
      )
      if (!search) return null
      const link = search.match(/href="(\/lyrics\/[^"]+)"/)
      if (!link) return null
      const page = await getText(`https://www.musixmatch.com${link[1]}`)
      if (!page) return null
      const chunks: string[] = []
      const pattern = /class="mxm-lyrics__content[^"]*"[^>]*>([\s\S]*?)<\/span>/gi
      let match: RegExpExecArray | null
      while ((match = pattern.exec(page)) !== null) chunks.push(stripHtml(match[1]))
      if (chunks.length === 0) return null
      return cleanText(chunks.join('\n'))
    }
  },
  {
    id: 'azlyrics',
    label: PROVIDER_LABELS.azlyrics,
    async fetch({ title, artist }) {
      const search = await getText(
        `https://search.azlyrics.com/search.php?q=${encodeURIComponent(`${title} ${artist}`)}`
      )
      if (!search) return null
      const link = search.match(/href="(https:\/\/www\.azlyrics\.com\/lyrics\/[^"]+\.html)"/)
      if (!link) return null
      const page = await getText(link[1])
      if (!page) return null
      const match = page.match(/<div class="ringtone">[\s\S]*?<\/div>[\s\S]*?<div>([\s\S]*?)<\/div>/i)
      if (match) return cleanText(stripHtml(match[1]))
      const fallback = page.match(/<div class="lead">[\s\S]*?<\/div>([\s\S]*?)<\/div>/i)
      if (fallback) return cleanText(stripHtml(fallback[1]))
      return null
    }
  },
  {
    id: 'letras',
    label: PROVIDER_LABELS.letras,
    async fetch({ title, artist }) {
      const search = await getText(`https://www.letras.mus.br/?q=${encodeURIComponent(`${title} ${artist}`)}`)
      if (!search) return null
      const link = search.match(/href="(https:\/\/www\.letras\.mus\.br\/[^"/]+\/[^"/]+\/)"/)
      if (!link) return null
      const page = await getText(link[1])
      if (!page) return null
      const match = page.match(/<div class="cnt-letra[^"]*"[^>]*>([\s\S]*?)<\/div>/i)
      if (!match) return null
      return cleanText(stripHtml(match[1]))
    }
  }
]

export function lyricProviderList(): Array<{ id: string; label: string }> {
  return providers.map((provider) => ({ id: provider.id, label: provider.label }))
}

export async function fetchLyrics(query: LyricQuery): Promise<LyricResult[]> {
  const title = query.title.trim()
  const artist = query.artist.trim()
  if (!title) return []

  const enabled = Array.isArray(query.enabled) ? query.enabled : providers.map((provider) => provider.id)
  const active = providers.filter((provider) => enabled.includes(provider.id))

  const settled = await Promise.allSettled(
    active.map(async (provider) => ({
      source: provider.label,
      text: await provider.fetch({ ...query, title, artist })
    }))
  )

  const results: LyricResult[] = []
  for (const item of settled) {
    if (item.status !== 'fulfilled' || !item.value.text) continue
    const value = item.value.text
    if (typeof value === 'string') {
      results.push({ source: item.value.source, text: value })
    } else if (value.text) {
      results.push({ source: item.value.source, text: value.text, synced: Boolean(value.synced) })
    }
  }
  results.sort((a, b) => Number(Boolean(b.synced)) - Number(Boolean(a.synced)))
  return results
}
