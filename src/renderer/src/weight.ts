import type { Song, SongStat } from '../../shared/types'

const GENRE_TILT: Array<[string, number]> = [
  ['podcast', -10],
  ['audiobook', -10],
  ['speech', -8],
  ['ambient', -4],
  ['drone', -5],
  ['noise', -7],
  ['experimental', -5],
  ['classical', -2],
  ['jazz', -1],
  ['pop', 3],
  ['dance', 3],
  ['electronic', 2],
  ['hip hop', 2],
  ['rap', 2],
  ['rock', 2],
  ['metal', 1],
  ['punk', 1],
  ['folk', 1],
  ['indie', 1]
]

export function songWeight(song: Song, stat?: SongStat | null): number {
  let score = 50

  const genre = (song.genre ?? '').toLowerCase()
  for (const [key, tilt] of GENRE_TILT) {
    if (genre.includes(key)) {
      score += tilt
      break
    }
  }

  const duration = song.duration || 0
  if (duration > 0) {
    if (duration <= 30) score -= 12
    else if (duration < 90) score -= 4
    else if (duration <= 300) score += 6
    else if (duration <= 480) score += 2
    else if (duration <= 600) score -= 4
    else score -= 10
  }

  const year = song.year ?? 0
  if (year > 0 && year < 1980) score -= 1

  const plays = stat?.plays ?? 0
  const completions = stat?.completions ?? 0
  const skips = stat?.skips ?? 0
  const earlySkips = stat?.earlySkips ?? 0
  const loops = stat?.loops ?? 0

  score += Math.min(24, completions * 6)
  score += Math.min(6, Math.max(0, plays - completions) * 1.5)
  score -= Math.min(30, skips * 8)
  score -= Math.min(45, earlySkips * 15)
  score += Math.min(30, loops * 8)

  return Math.max(0, Math.min(100, Math.round(score)))
}

export function weightTier(weight: number): 'low' | 'mid' | 'high' {
  if (weight >= 70) return 'high'
  if (weight >= 40) return 'mid'
  return 'low'
}

export function weightHint(song: Song, weight: number): string {
  const reason =
    weight >= 70
      ? 'You tend to listen to this song to the end.'
      : weight >= 40
        ? 'You listen to this song sometimes.'
        : 'You often skip this song early.'
  return `Listen weight ${weight} of 100 for "${song.title}". ${reason} The score uses genre, length, full listens, skips in the first 10 seconds and loops.`
}
