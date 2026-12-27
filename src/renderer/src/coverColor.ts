import { coverArtUrl } from './format'

const cache = new Map<string, string | null>()
const pending = new Map<string, Promise<string | null>>()

function toHex(r: number, g: number, b: number): string {
  const part = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  else if (max === gn) h = ((bn - rn) / d + 2) / 6
  else h = ((rn - gn) / d + 4) / 6
  return [h * 360, s, l]
}

export function dominantCoverColor(coverArt: string | null | undefined): Promise<string | null> {
  if (!coverArt) return Promise.resolve(null)
  if (cache.has(coverArt)) return Promise.resolve(cache.get(coverArt) ?? null)
  const running = pending.get(coverArt)
  if (running) return running
  const task = (async (): Promise<string | null> => {
    try {
      if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null
      const response = await fetch(coverArtUrl(coverArt, 128))
      if (!response.ok) return null
      const blob = await response.blob()
      const bitmap = await createImageBitmap(blob)
      const size = 32
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return null
      context.drawImage(bitmap, 0, 0, size, size)
      if (typeof bitmap.close === 'function') bitmap.close()
      const pixels = context.getImageData(0, 0, size, size).data
      const buckets = new Map<number, { r: number; g: number; b: number; count: number; score: number }>()
      let fallback = { r: 0, g: 0, b: 0, count: 0 }
      for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3]
        if (alpha < 160) continue
        const r = pixels[i]
        const g = pixels[i + 1]
        const b = pixels[i + 2]
        fallback.r += r
        fallback.g += g
        fallback.b += b
        fallback.count += 1
        const [h, s, l] = rgbToHsl(r, g, b)
        if (s < 0.16 || l < 0.08 || l > 0.94) continue
        const key = Math.floor(h / 24)
        const entry = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0, score: 0 }
        entry.r += r
        entry.g += g
        entry.b += b
        entry.count += 1
        entry.score += 0.35 + s * (1 - Math.abs(l - 0.5))
        buckets.set(key, entry)
      }
      let best: { r: number; g: number; b: number; count: number; score: number } | null = null
      for (const entry of buckets.values()) {
        if (!best || entry.score > best.score) best = entry
      }
      if (best && best.count > 0) {
        return toHex(best.r / best.count, best.g / best.count, best.b / best.count)
      }
      if (fallback.count > 0) {
        return toHex(fallback.r / fallback.count, fallback.g / fallback.count, fallback.b / fallback.count)
      }
      return null
    } catch {
      return null
    }
  })().then((color) => {
    cache.set(coverArt, color)
    pending.delete(coverArt)
    return color
  })
  pending.set(coverArt, task)
  return task
}
