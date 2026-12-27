import type { PodcastEpisode } from './types'
import { sha1Hex } from './sha1'

export const MAX_FEED_BYTES = 8_000_000
export const MAX_EPISODES = 500

function codePointText(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return ''
  if (code >= 0xd800 && code <= 0xdfff) return ''
  return String.fromCodePoint(code)
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_all, hex: string) => codePointText(parseInt(hex, 16)))
    .replace(/&#(\d+);/gi, (_all, dec: string) => codePointText(Number(dec)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

function stripTags(textInput: string): string {
  const text = unmaskCdata(textInput)
  const cleanOutside = (part: string): string => decodeEntities(part).replace(/<[^>]+>/g, ' ')
  let out = ''
  let last = 0
  const pattern = /<!\[CDATA\[([\s\S]*?)\]\]>/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    out += ` ${cleanOutside(text.slice(last, match.index))} ${decodeEntities(match[1].replace(/<[^>]+>/g, ' '))} `
    last = match.index + match[0].length
  }
  out += ` ${cleanOutside(text.slice(last))}`
  return out.replace(/\s+/g, ' ').trim()
}

function tagContent(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  return match ? match[1] : ''
}

function firstTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>`, 'i'))
  return match ? match[0] : ''
}

function attrValue(tag: string, name: string): string {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  return match ? decodeEntities(match[2] ?? match[3] ?? '') : ''
}

function safeUrl(value: string, base?: string): string | null {
  const clean = value.trim()
  if (!clean) return null
  try {
    const url = base ? new URL(clean, base) : new URL(clean)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function imageFrom(xml: string, base?: string): string | null {
  const fromItunes = safeUrl(attrValue(firstTag(xml, 'itunes:image'), 'href'), base)
  if (fromItunes) return fromItunes
  const fromMedia = safeUrl(attrValue(firstTag(xml, 'media:content'), 'url'), base)
  if (fromMedia) return fromMedia
  const imageBlock = tagContent(xml, 'image')
  return safeUrl(stripTags(tagContent(imageBlock, 'url')), base)
}

function parseDuration(value: string): number | null {
  const text = stripTags(value)
  if (!text) return null
  if (/^\d+(\.\d+)?$/.test(text)) return Math.round(Number(text))
  const parts = text.split(':').map((part) => Number(part))
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return null
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1])
  return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
}

function listCategories(head: string): string[] {
  const out: string[] = []
  const pattern = /<itunes:category\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(head)) !== null) {
    const value = attrValue(match[0], 'text').trim()
    if (value && !out.some((item) => item.toLowerCase() === value.toLowerCase())) out.push(value)
    if (out.length >= 6) break
  }
  return out
}

function maskCdata(xml: string): string {
  return xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_all, inner: string) => `<![CDATA[${inner.replace(/</g, '\u0000')}]]>`)
}

function unmaskCdata(xml: string): string {
  return xml.replace(/\u0000/g, '<')
}

export interface ParsedFeed {
  title: string
  creator: string
  description: string
  imageUrl: string | null
  categories: string[]
  explicit: boolean
  episodes: PodcastEpisode[]
}

export function parseFeed(xml: string, feedUrl: string): ParsedFeed {
  const masked = maskCdata(xml)
  const channel = masked.match(/<channel(?:\s[^>]*)?>([\s\S]*?)<\/channel>/i)
  if (!channel) throw new Error('This address is not a podcast RSS feed.')
  const head = channel[1].split(/<item(?:\s[^>]*)?>/i)[0]
  const title = stripTags(tagContent(head, 'title')) || 'Untitled podcast'
  let creator = stripTags(tagContent(head, 'itunes:author'))
  if (!creator) {
    const editor = stripTags(tagContent(head, 'managingEditor'))
    const inBrackets = editor.match(/\(([^)]+)\)/)
    creator = inBrackets ? inBrackets[1].trim() : editor.replace(/\S+@\S+/, '').trim()
  }
  if (!creator) creator = 'Unknown creator'
  const description = stripTags(
    tagContent(head, 'itunes:summary') || tagContent(head, 'description')
  ).slice(0, 4000)
  const explicitText = stripTags(tagContent(head, 'itunes:explicit')).toLowerCase()
  const explicit = explicitText === 'yes' || explicitText === 'true' || explicitText === 'explicit'
  const items = channel[1].match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? []
  const episodes: PodcastEpisode[] = []
  const seen = new Set<string>()
  for (const item of items) {
    const episodeTitle = stripTags(tagContent(item, 'title')) || 'Untitled episode'
    const audioUrl = safeUrl(attrValue(firstTag(item, 'enclosure'), 'url'), feedUrl)
    if (!audioUrl) continue
    const guid = stripTags(tagContent(item, 'guid')) || audioUrl
    const id = `ep-${sha1Hex(`${feedUrl}|${guid}`).slice(0, 16)}`
    if (seen.has(id)) continue
    seen.add(id)
    const episodeDescription = stripTags(
      tagContent(item, 'itunes:summary') ||
        tagContent(item, 'description') ||
        tagContent(item, 'content:encoded')
    ).slice(0, 4000)
    const dateText = stripTags(
      tagContent(item, 'pubDate') || tagContent(item, 'published') || tagContent(item, 'updated')
    )
    const parsedDate = dateText ? Date.parse(dateText) : NaN
    episodes.push({
      id,
      title: episodeTitle,
      description: episodeDescription,
      publishedAt: Number.isFinite(parsedDate) ? parsedDate : null,
      duration: parseDuration(tagContent(item, 'itunes:duration')),
      audioUrl,
      imageUrl: imageFrom(item, feedUrl),
      played: false,
      finished: false,
      position: 0
    })
  }
  episodes.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
  if (episodes.length > MAX_EPISODES) episodes.length = MAX_EPISODES
  return {
    title,
    creator,
    description,
    imageUrl: imageFrom(head, feedUrl),
    categories: listCategories(head),
    explicit,
    episodes
  }
}

export async function fetchFeedText(feedUrl: string): Promise<string> {
  const url = feedUrl.trim()
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('Enter a full feed address that starts with http:// or https://.')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  const timedOut = (): Error => new Error('The podcast feed took too long to answer.')
  const unreachable = (): Error =>
    new Error('Could not reach this podcast feed. Check the address and your internet connection.')
  try {
    let response: Response
    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': 'Tosho/1.0 (podcast player)',
          Accept: 'application/rss+xml, application/xml, text/xml, */*'
        },
        redirect: 'follow',
        signal: controller.signal
      })
    } catch {
      throw controller.signal.aborted ? timedOut() : unreachable()
    }
    if (!response.ok) {
      try {
        void response.body?.cancel().catch(() => undefined)
      } catch {
      }
      throw new Error(`The podcast feed answered with error ${response.status}.`)
    }
    const sizeHeader = Number(response.headers.get('content-length') ?? '')
    if (Number.isFinite(sizeHeader) && sizeHeader > MAX_FEED_BYTES) throw new Error('This podcast feed is too large.')
    let text: string
    try {
      text = await response.text()
    } catch {
      throw controller.signal.aborted ? timedOut() : unreachable()
    }
    if (text.length > MAX_FEED_BYTES) throw new Error('This podcast feed is too large.')
    return text
  } finally {
    clearTimeout(timer)
  }
}

export function mergeEpisodes(fresh: PodcastEpisode[], old: PodcastEpisode[]): PodcastEpisode[] {
  const byId = new Map(old.map((episode) => [episode.id, episode]))
  return fresh.map((episode) => {
    const previous = byId.get(episode.id)
    if (!previous) return episode
    return {
      ...episode,
      played: previous.played,
      finished: previous.finished,
      position: previous.position
    }
  })
}

export function podcastIdFor(feedUrl: string): string {
  return `pod-${sha1Hex(feedUrl.trim()).slice(0, 16)}`
}
