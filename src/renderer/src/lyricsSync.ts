export interface SyncedLine {
  time: number
  text: string
}

export interface ParsedLyrics {
  lines: SyncedLine[]
  timed: boolean
  estimated: boolean
}

const TIME_TAG = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g
const OFFSET_TAG = /\[offset:\s*([+-]?\d+)\s*\]/i
const WORD_TAG = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g

function parseTimestamp(minutes: string, seconds: string, fraction?: string): number {
  let value = Number(minutes) * 60 + Number(seconds)
  if (fraction) value += Number(fraction) / Math.pow(10, fraction.length)
  return value
}

export function parseLyrics(text: string, duration: number): ParsedLyrics {
  const rawLines = text.replace(/\r/g, '').split('\n')

  let offsetSeconds = 0
  const offsetMatch = OFFSET_TAG.exec(text)
  if (offsetMatch) {
    const value = Number(offsetMatch[1])
    if (Number.isFinite(value)) offsetSeconds = -value / 1000
  }

  const timed: SyncedLine[] = []
  for (const raw of rawLines) {
    const tags: number[] = []
    TIME_TAG.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TIME_TAG.exec(raw)) !== null) {
      tags.push(parseTimestamp(match[1], match[2], match[3]) + offsetSeconds)
    }
    if (tags.length === 0) continue
    const lyric = raw.replace(TIME_TAG, '').replace(WORD_TAG, '').trim()
    if (!lyric) continue
    for (const time of tags) timed.push({ time: Math.max(0, time), text: lyric })
  }

  if (timed.length > 0) {
    timed.sort((a, b) => a.time - b.time)
    return { lines: timed, timed: true, estimated: false }
  }

  const plain = rawLines
    .map((line) => line.replace(WORD_TAG, '').trim())
    .filter((line) => line && !/^\[[a-zA-Z]+:[^\]]*\]$/.test(line))

  if (plain.length === 0) return { lines: [], timed: false, estimated: false }

  if (!Number.isFinite(duration) || duration <= 0) {
    return { lines: plain.map((line) => ({ time: 0, text: line })), timed: false, estimated: false }
  }

  const intro = Math.min(4, duration * 0.05)
  const span = Math.max(1, duration - intro - duration * 0.04)
  const step = span / plain.length
  return {
    lines: plain.map((line, index) => ({ time: intro + index * step, text: line })),
    timed: true,
    estimated: true
  }
}

export function activeLineIndex(lines: SyncedLine[], time: number): number {
  if (lines.length === 0) return -1
  if (time + 0.12 < lines[0].time) return -1
  let active = 0
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].time <= time + 0.12) active = i
    else break
  }
  return active
}
