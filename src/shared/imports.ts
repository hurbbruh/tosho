import type { Song } from './types'

export interface TrackQuery {
  title: string
  artist: string
  album?: string
}


function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  const input = text.replace(/^\uFEFF/, '')
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      if (row.some((cell) => cell.trim() !== '')) rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    if (row.some((cell) => cell.trim() !== '')) rows.push(row)
  }
  return rows
}

function headerKey(cell: string): string {
  return cell
    .toLowerCase()
    .replace(/\uFEFF/g, '')
    .replace(/[^a-z0-9]/g, '')
}

const TITLE_KEYS = new Set(['trackname', 'tracktitle', 'title', 'song', 'songtitle', 'name', 'track'])
const ARTIST_KEYS = new Set(['artistnames', 'artistname', 'artists', 'artist', 'albumartist', 'performer'])
const ALBUM_KEYS = new Set(['albumname', 'album', 'release', 'releasealbum'])

function findColumn(header: string[], keys: Set<string>, exclude: Set<number>): number {
  for (let i = 0; i < header.length; i += 1) {
    if (exclude.has(i)) continue
    if (keys.has(headerKey(header[i]))) return i
  }
  return -1
}

function splitTitleArtist(line: string): { title: string; artist: string } {
  const separators = [' - ', ' – ', ' — ', '\t']
  for (const separator of separators) {
    const index = line.indexOf(separator)
    if (index > 0) {
      return { title: line.slice(0, index).trim(), artist: line.slice(index + separator.length).trim() }
    }
  }
  return { title: line.trim(), artist: '' }
}

export function parseCsvTracks(text: string): TrackQuery[] {
  const rows = parseCsv(text)
  if (rows.length === 0) return []
  const first = rows[0]
  const used = new Set<number>()
  const titleIndex = findColumn(first, TITLE_KEYS, used)
  if (titleIndex >= 0) used.add(titleIndex)
  const artistIndex = findColumn(first, ARTIST_KEYS, used)
  if (artistIndex >= 0) used.add(artistIndex)
  const albumIndex = findColumn(first, ALBUM_KEYS, used)

  const tracks: TrackQuery[] = []
  if (titleIndex >= 0) {
    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i]
      const title = (row[titleIndex] ?? '').trim()
      if (!title) continue
      const artist = artistIndex >= 0 ? (row[artistIndex] ?? '').trim() : ''
      const album = albumIndex >= 0 ? (row[albumIndex] ?? '').trim() : ''
      tracks.push({ title, artist, album })
    }
    return tracks
  }

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]
    const cells = row.map((cell) => cell.trim())
    if (cells.length === 1) {
      if (!cells[0]) continue
      const split = splitTitleArtist(cells[0])
      if (split.title) tracks.push({ title: split.title, artist: split.artist, album: '' })
      continue
    }
    const title = cells[0] ?? ''
    if (!title) continue
    if (/^(https?:|spotify:)/i.test(title)) continue
    tracks.push({ title, artist: cells[1] ?? '', album: cells[2] ?? '' })
  }
  return tracks
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]\s*/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

interface LibraryEntry {
  song: Song
  title: string
  artist: string
  album: string
}

function artistMatches(wantedArtist: string, haveArtist: string): number {
  if (!wantedArtist) return 0
  if (haveArtist === wantedArtist) return 4
  const parts = wantedArtist
    .split(/[,&]|\bfeat\b|\bft\b|\bwith\b/i)
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.some((part) => part === haveArtist)) return 4
  if (haveArtist.includes(wantedArtist) || wantedArtist.includes(haveArtist)) return 2
  if (parts.some((part) => part.length >= 3 && (haveArtist.includes(part) || part.includes(haveArtist)))) return 2
  return -3
}

function scoreCandidate(entry: LibraryEntry, wanted: { title: string; artist: string; album: string }): number {
  let score = 0
  if (entry.title === wanted.title) score += 6
  else if (entry.title.includes(wanted.title) || wanted.title.includes(entry.title)) score += 3
  score += artistMatches(wanted.artist, entry.artist)
  if (wanted.album && entry.album === wanted.album) score += 1
  else if (wanted.album && (entry.album.includes(wanted.album) || wanted.album.includes(entry.album))) score += 0.5
  return score
}

export function matchLibraryTracks(
  tracks: TrackQuery[],
  library: Song[]
): { matched: Song[]; matchedCount: number; total: number; misses: string[] } {
  const entries: LibraryEntry[] = library
    .filter((song) => !song.streamUrl && song.id)
    .map((song) => ({
      song,
      title: normalize(song.title),
      artist: normalize(song.artist),
      album: normalize(song.album)
    }))
  const byTitle = new Map<string, LibraryEntry[]>()
  const byGram = new Map<string, LibraryEntry[]>()
  const shortTitles: LibraryEntry[] = []
  for (const entry of entries) {
    const list = byTitle.get(entry.title)
    if (list) list.push(entry)
    else byTitle.set(entry.title, [entry])
    if (entry.title.length < 4) {
      shortTitles.push(entry)
      continue
    }
    const seenGrams = new Set<string>()
    for (let i = 0; i + 4 <= entry.title.length; i += 1) {
      const gram = entry.title.slice(i, i + 4)
      if (seenGrams.has(gram)) continue
      seenGrams.add(gram)
      const bucket = byGram.get(gram)
      if (bucket) bucket.push(entry)
      else byGram.set(gram, [entry])
    }
  }

  function fuzzyCandidates(title: string): LibraryEntry[] {
    const found = new Set<LibraryEntry>()
    if (title.length >= 4) {
      for (const entry of byGram.get(title.slice(0, 4)) ?? []) found.add(entry)
      for (let i = 0; i + 4 <= title.length; i += 1) {
        for (const entry of byGram.get(title.slice(i, i + 4)) ?? []) found.add(entry)
      }
    }
    for (const entry of shortTitles) {
      if (entry.title.includes(title) || title.includes(entry.title)) found.add(entry)
    }
    return [...found]
  }

  const matched: Song[] = []
  const misses: string[] = []
  const seen = new Set<string>()
  let matchedCount = 0

  for (const track of tracks) {
    const wanted = {
      title: normalize(track.title),
      artist: normalize(track.artist),
      album: normalize(track.album ?? '')
    }
    if (!wanted.title) {
      misses.push(`${track.title}${track.artist ? ` — ${track.artist}` : ''}`)
      continue
    }
    const exact = byTitle.get(wanted.title) ?? []
    const pool = exact.length > 0 ? exact : fuzzyCandidates(wanted.title)
    let best: LibraryEntry | null = null
    let bestScore = 0
    for (const entry of pool) {
      if (!exact.length && !(entry.title.includes(wanted.title) || wanted.title.includes(entry.title))) continue
      const score = scoreCandidate(entry, wanted)
      if (score > bestScore) {
        best = entry
        bestScore = score
      }
    }
    const threshold = wanted.artist ? 4 : 3
    if (best && bestScore >= threshold) {
      matchedCount += 1
      if (!seen.has(best.song.id)) {
        seen.add(best.song.id)
        matched.push(best.song)
      }
    } else {
      misses.push(`${track.title}${track.artist ? ` — ${track.artist}` : ''}`)
    }
  }

  return { matched, matchedCount, total: tracks.length, misses }
}


export function parseTrackList(text: string): TrackQuery[] {
  const trimmed = text.trim()
  const tracks: TrackQuery[] = []

  let parsedJson = false
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown
      const list = Array.isArray(parsed) ? parsed : [parsed]
      for (const item of list) {
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>
          const title = typeof record.title === 'string' ? record.title : typeof record.name === 'string' ? record.name : ''
          const artistRaw = record.artist ?? record.artists ?? record.artistName
          let artist = ''
          if (typeof artistRaw === 'string') artist = artistRaw
          else if (Array.isArray(artistRaw)) {
            artist = artistRaw
              .map((entry) =>
                typeof entry === 'string'
                  ? entry
                  : entry && typeof entry === 'object' && typeof (entry as { name?: unknown }).name === 'string'
                    ? (entry as { name: string }).name
                    : ''
              )
              .filter(Boolean)
              .join(', ')
          }
          if (title) tracks.push({ title, artist })
        }
      }
      parsedJson = true
    } catch {
      parsedJson = false
    }
  }
  if (!parsedJson) {
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line) continue
      let title = line
      let artist = ''
      const separators = [' - ', '\t', ' – ', ' — ']
      for (const separator of separators) {
        const index = line.indexOf(separator)
        if (index > 0) {
          title = line.slice(0, index).trim()
          artist = line.slice(index + separator.length).trim()
          break
        }
      }
      if (!artist && line.includes(',')) {
        const index = line.indexOf(',')
        title = line.slice(0, index).trim()
        artist = line.slice(index + 1).trim()
      }
      if (title) tracks.push({ title, artist })
    }
  }

  return tracks
}

export function scoreSearchCandidate(candidate: Song, query: TrackQuery): number {
  const wantedTitle = normalize(query.title)
  const haveTitle = normalize(candidate.title)
  const wantedArtist = normalize(query.artist)
  const haveArtist = normalize(candidate.artist)
  let score = 0
  if (haveTitle === wantedTitle) score += 6
  else if (haveTitle.includes(wantedTitle) || wantedTitle.includes(haveTitle)) score += 3
  if (wantedArtist) {
    if (haveArtist === wantedArtist) score += 4
    else if (haveArtist.includes(wantedArtist) || wantedArtist.includes(haveArtist)) score += 2
    else score -= 3
  }
  return score
}
