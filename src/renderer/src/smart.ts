import type { LocalPlaylist, PlayStats, SmartField, SmartOp, SmartRule, Song } from '../../shared/types'

export const SMART_FIELDS: Array<{ value: SmartField; label: string; kind: 'text' | 'number' | 'boolean' }> = [
  { value: 'genre', label: 'Genre', kind: 'text' },
  { value: 'artist', label: 'Artist', kind: 'text' },
  { value: 'album', label: 'Album', kind: 'text' },
  { value: 'title', label: 'Track title', kind: 'text' },
  { value: 'year', label: 'Year', kind: 'number' },
  { value: 'duration', label: 'Duration (seconds)', kind: 'number' },
  { value: 'plays', label: 'Times played here', kind: 'number' },
  { value: 'skips', label: 'Times skipped here', kind: 'number' },
  { value: 'score', label: 'Taste score', kind: 'number' },
  { value: 'starred', label: 'Favorite', kind: 'boolean' }
]

export const SMART_OPS: Array<{ value: SmartOp; label: string }> = [
  { value: 'contains', label: 'contains' },
  { value: 'notContains', label: 'does not contain' },
  { value: 'equals', label: 'equals' },
  { value: 'gt', label: 'is greater than' },
  { value: 'gte', label: 'is at least' },
  { value: 'lt', label: 'is less than' },
  { value: 'lte', label: 'is at most' },
  { value: 'is', label: 'is' }
]

export const FIELD_LABELS: Record<SmartField, string> = {
  genre: 'genre',
  artist: 'artist',
  album: 'album',
  title: 'title',
  year: 'year',
  duration: 'duration',
  plays: 'plays',
  skips: 'skips',
  score: 'taste score',
  starred: 'favorite'
}

export const OP_LABELS: Record<SmartOp, string> = {
  contains: 'contains',
  notContains: 'does not contain',
  equals: 'equals',
  gt: 'is greater than',
  gte: 'is at least',
  lt: 'is less than',
  lte: 'is at most',
  is: 'is'
}

function textValue(song: Song, field: SmartField): string {
  switch (field) {
    case 'genre':
      return song.genre ?? ''
    case 'artist':
      return song.artist ?? ''
    case 'album':
      return song.album ?? ''
    case 'title':
      return song.title ?? ''
    default:
      return ''
  }
}

function numberValue(song: Song, field: SmartField, stats: PlayStats): number {
  const stat = stats[song.id]
  switch (field) {
    case 'year':
      return song.year ?? 0
    case 'duration':
      return song.duration ?? 0
    case 'plays':
      return stat?.plays ?? 0
    case 'skips':
      return stat?.skips ?? 0
    case 'score':
      return stat?.score ?? 0
    default:
      return 0
  }
}

export function evaluateRule(song: Song, rule: SmartRule, stats: PlayStats): boolean {
  const raw = rule.value.trim()
  const wanted = raw.toLowerCase()

  if (rule.field === 'starred') {
    const target = wanted === 'yes' || wanted === 'true' || wanted === '1'
    const equal = rule.op === 'is' || rule.op === 'equals'
    return equal ? Boolean(song.starred) === target : Boolean(song.starred) !== target
  }

  if (rule.field === 'year' || rule.field === 'duration' || rule.field === 'plays' || rule.field === 'skips' || rule.field === 'score') {
    const target = Number(raw)
    if (!Number.isFinite(target) || raw === '') return false
    if (rule.field === 'year' && song.year === null) return false
    const value = numberValue(song, rule.field, stats)
    switch (rule.op) {
      case 'gt':
        return value > target
      case 'gte':
        return value >= target
      case 'lt':
        return value < target
      case 'lte':
        return value <= target
      case 'equals':
      case 'is':
        return value === target
      case 'contains':
        return String(value).includes(String(target))
      case 'notContains':
        return !String(value).includes(String(target))
      default:
        return true
    }
  }

  const value = textValue(song, rule.field).toLowerCase()
  if (!wanted) return false
  switch (rule.op) {
    case 'contains':
      return value.includes(wanted)
    case 'notContains':
      return !value.includes(wanted)
    case 'equals':
    case 'is':
      return value === wanted
    case 'gt':
      return value.localeCompare(wanted) > 0
    case 'gte':
      return value.localeCompare(wanted) >= 0
    case 'lt':
      return value.localeCompare(wanted) < 0
    case 'lte':
      return value.localeCompare(wanted) <= 0
    default:
      return true
  }
}

export function evaluateSmartPlaylist(
  playlist: Pick<LocalPlaylist, 'rules' | 'match'>,
  songs: Song[],
  stats: PlayStats
): Song[] {
  const rules = playlist.rules.filter((rule) => rule.field && rule.value.trim() !== '')
  if (rules.length === 0) return []
  return songs.filter((song) => {
    const results = rules.map((rule) => evaluateRule(song, rule, stats))
    return playlist.match === 'any' ? results.some(Boolean) : results.every(Boolean)
  })
}

export function newRuleId(): string {
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}
