import type {
  CatPersonalitySetting,
  Podcast,
  PodcastCreator,
  PodcastEpisode,
  Song,
  SongStat
} from '../../shared/types'
import { catPersonality as getCatPersonality, isCatPersonality } from '../../shared/cats'
import { songWeight } from './weight'

export interface SongFlags {
  hiddenGem: boolean
  catPick: boolean
}

export function isHiddenGem(song: Song, stat?: SongStat | null): boolean {
  if (song.streamUrl) return false
  if ((stat?.plays ?? 0) > 0) return false
  return songWeight(song, stat) >= 55
}

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 1000003
  }
  return hash
}

export function isCatPick(
  song: Song,
  stat: SongStat | null | undefined,
  personality: CatPersonalitySetting
): boolean {
  if (song.streamUrl) return false
  const wanted: string = isCatPersonality(personality) ? personality : 'witch'
  if (wanted === 'chaos') return hashString(song.id) % 7 === 0

  const plays = stat?.plays ?? 0
  const weight = songWeight(song, stat)

  if (wanted === 'match') return weight >= 65
  if (wanted === 'opposite') {
    const skipped = (stat?.earlySkips ?? 0) + (stat?.skips ?? 0) > 0 && plays <= 2
    return skipped || (plays === 0 && weight < 55) || weight <= 35
  }

  const genre = (song.genre ?? '').toLowerCase()
  if (!genre) return false
  const def = getCatPersonality(wanted)
  return def.genres.some((word) => genre.includes(word))
}

export function songFlags(
  song: Song,
  stat: SongStat | null | undefined,
  personality: CatPersonalitySetting
): SongFlags {
  return {
    hiddenGem: isHiddenGem(song, stat),
    catPick: isCatPick(song, stat, personality)
  }
}

const NEW_EPISODE_MS = 14 * 24 * 60 * 60 * 1000

export interface PodcastEpisodeFlags {
  podcast: boolean
  newEpisode: boolean
  inProgress: boolean
  finished: boolean
}

export function podcastEpisodeFlags(episode: PodcastEpisode, now = Date.now()): PodcastEpisodeFlags {
  const age = episode.publishedAt === null ? Number.POSITIVE_INFINITY : now - episode.publishedAt
  return {
    podcast: true,
    newEpisode: !episode.played && !episode.finished && age <= NEW_EPISODE_MS,
    inProgress: !episode.finished && episode.position > 30,
    finished: episode.finished
  }
}

export interface PodcastCreatorFlags {
  podcastCreator: boolean
  newEpisodes: boolean
  multipleShows: boolean
  explicit: boolean
}

export function podcastCreatorFlags(creator: PodcastCreator, podcasts: Podcast[], now = Date.now()): PodcastCreatorFlags {
  const shows = podcasts.filter((podcast) => creator.podcastIds.includes(podcast.id))
  const newEpisodes = shows.some((podcast) =>
    podcast.episodes.some((episode) => podcastEpisodeFlags(episode, now).newEpisode)
  )
  return {
    podcastCreator: true,
    newEpisodes,
    multipleShows: shows.length > 1,
    explicit: shows.some((podcast) => podcast.explicit)
  }
}
