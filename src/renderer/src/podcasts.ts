import type { Podcast, PodcastCreator } from '../../shared/types'
import { podcastEpisodeFlags } from './flags'

export function creatorIdFor(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `creator-${slug || 'unknown'}`
}

export function listPodcastCreators(podcasts: Podcast[]): PodcastCreator[] {
  const map = new Map<string, PodcastCreator>()
  for (const podcast of podcasts) {
    const name = (podcast.creator || 'Unknown creator').trim()
    const id = creatorIdFor(name)
    const existing = map.get(id) ?? {
      id,
      name,
      podcastIds: [],
      categories: [],
      episodeCount: 0,
      latestPublishedAt: null,
      newEpisodeCount: 0
    }
    existing.podcastIds.push(podcast.id)
    existing.episodeCount += podcast.episodes.length
    for (const category of podcast.categories) {
      if (!existing.categories.includes(category)) existing.categories.push(category)
    }
    for (const episode of podcast.episodes) {
      if (podcastEpisodeFlags(episode).newEpisode) existing.newEpisodeCount += 1
      if (episode.publishedAt !== null && (existing.latestPublishedAt === null || episode.publishedAt > existing.latestPublishedAt)) {
        existing.latestPublishedAt = episode.publishedAt
      }
    }
    map.set(id, existing)
  }
  return [...map.values()]
}

export function findPodcastCreator(id: string, podcasts: Podcast[]): PodcastCreator | null {
  return listPodcastCreators(podcasts).find((creator) => creator.id === id) ?? null
}

export function podcastHue(podcast: Podcast): number {
  let hash = 0
  for (let i = 0; i < podcast.id.length; i += 1) hash = (hash * 31 + podcast.id.charCodeAt(i)) % 360
  return hash
}

export function formatEpisodeDate(ms: number | null): string {
  if (ms === null) return ''
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatEpisodeDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return ''
  const totalMinutes = Math.round(seconds / 60)
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)} min`
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`
}
