export function formatTime(seconds?: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function formatTotalDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return ''
  const minutes = Math.round(totalSeconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`
}

export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function serverLabel(serverUrl: string): string {
  try {
    const url = new URL(serverUrl)
    const path = url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '')
    return `${url.host}${path}`
  } catch {
    return serverUrl
  }
}

export interface MediaUrlBuilder {
  coverArtUrl?: (id: string, size: number) => string
  streamUrl?: (id: string) => string
  imageProxyUrl?: (url: string) => string
  playlistCoverUrl?: (fileName: string) => string
  radioUrl?: (url: string) => string
}

let mediaUrlBuilder: MediaUrlBuilder = {}

export function setMediaUrlBuilder(builder: MediaUrlBuilder): void {
  mediaUrlBuilder = builder
}

export function coverArtUrl(id: string, size = 600): string {
  return mediaUrlBuilder.coverArtUrl?.(id, size) ?? `tosho://cover/${encodeURIComponent(id)}?size=${size}`
}

export function streamUrl(id: string): string {
  return mediaUrlBuilder.streamUrl?.(id) ?? `tosho://stream/${encodeURIComponent(id)}`
}

export function imageProxyUrl(url: string): string {
  return mediaUrlBuilder.imageProxyUrl?.(url) ?? `tosho://image/${encodeURIComponent(url)}`
}

export function playlistCoverUrl(fileName: string): string {
  return mediaUrlBuilder.playlistCoverUrl?.(fileName) ?? `tosho://playlist-cover/${encodeURIComponent(fileName)}`
}

export function radioUrl(url: string): string {
  return mediaUrlBuilder.radioUrl?.(url) ?? `tosho://radio/${encodeURIComponent(url)}`
}

export function formatBigNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(value)
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}
