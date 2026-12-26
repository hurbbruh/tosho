import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Podcast, PodcastEpisodePatch } from '../shared/types'
import { fetchFeedText, mergeEpisodes, parseFeed, podcastIdFor } from '../shared/podcastFeed'

function podcastsFile(): string {
  return join(app.getPath('userData'), 'podcasts.json')
}

let podcasts: Podcast[] | null = null

async function load(): Promise<Podcast[]> {
  if (podcasts) return podcasts
  try {
    const text = await readFile(podcastsFile(), 'utf8')
    const data = JSON.parse(text) as unknown
    podcasts = Array.isArray(data)
      ? data.filter(
          (item): item is Podcast =>
            Boolean(item) && typeof item === 'object' && typeof (item as Podcast).id === 'string'
        )
      : []
  } catch {
    podcasts = []
  }
  return podcasts
}

async function save(): Promise<void> {
  const file = podcastsFile()
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(podcasts ?? [], null, 2), 'utf8')
}

export async function initPodcasts(): Promise<void> {
  await load()
}

export async function getPodcasts(): Promise<Podcast[]> {
  return [...(await load())]
}

export async function addPodcast(feedUrl: string): Promise<Podcast> {
  const list = await load()
  const url = feedUrl.trim()
  const xml = await fetchFeedText(url)
  const parsed = parseFeed(xml, url)
  const id = podcastIdFor(url)
  const existing = list.find((item) => item.id === id)
  const podcast: Podcast = {
    id,
    title: parsed.title,
    creator: parsed.creator,
    description: parsed.description,
    imageUrl: parsed.imageUrl,
    feedUrl: url,
    categories: parsed.categories,
    explicit: parsed.explicit,
    followed: existing?.followed ?? true,
    episodes: mergeEpisodes(parsed.episodes, existing?.episodes ?? []),
    lastFetchedAt: Date.now()
  }
  podcasts = existing ? list.map((item) => (item.id === id ? podcast : item)) : [...list, podcast]
  await save()
  return podcast
}

export async function refreshPodcast(id: string): Promise<Podcast> {
  const list = await load()
  const existing = list.find((item) => item.id === id)
  if (!existing) throw new Error('This podcast was not found.')
  const xml = await fetchFeedText(existing.feedUrl)
  const parsed = parseFeed(xml, existing.feedUrl)
  const podcast: Podcast = {
    ...existing,
    title: parsed.title,
    creator: parsed.creator,
    description: parsed.description,
    imageUrl: parsed.imageUrl,
    categories: parsed.categories,
    explicit: parsed.explicit,
    episodes: mergeEpisodes(parsed.episodes, existing.episodes ?? []),
    lastFetchedAt: Date.now()
  }
  podcasts = list.map((item) => (item.id === id ? podcast : item))
  await save()
  return podcast
}

export async function setPodcastFollowed(id: string, followed: boolean): Promise<Podcast> {
  const list = await load()
  const existing = list.find((item) => item.id === id)
  if (!existing) throw new Error('This podcast was not found.')
  const podcast: Podcast = { ...existing, followed: Boolean(followed) }
  podcasts = list.map((item) => (item.id === id ? podcast : item))
  await save()
  return podcast
}

export async function removePodcast(id: string): Promise<void> {
  const list = await load()
  podcasts = list.filter((item) => item.id !== id)
  await save()
}

export async function updatePodcastEpisode(
  podcastId: string,
  episodeId: string,
  patch: PodcastEpisodePatch
): Promise<void> {
  const list = await load()
  let changed = false
  podcasts = list.map((podcast) => {
    if (podcast.id !== podcastId) return podcast
    let touched = false
    const episodes = podcast.episodes.map((episode) => {
      if (episode.id !== episodeId) return episode
      touched = true
      return {
        ...episode,
        played: patch.played ?? episode.played,
        finished: patch.finished ?? episode.finished,
        position:
          typeof patch.position === 'number' && Number.isFinite(patch.position)
            ? Math.max(0, Math.round(patch.position))
            : episode.position
      }
    })
    if (!touched) return podcast
    changed = true
    return { ...podcast, episodes }
  })
  if (changed) await save()
}
