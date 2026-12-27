import type { Podcast } from '../../../shared/types'
import { formatCount, imageProxyUrl } from '../format'
import { podcastEpisodeFlags } from '../flags'
import { creatorIdFor } from '../podcasts'
import { Icon } from './Icon'

interface PodcastCardProps {
  podcast: Podcast
  onOpenPodcast: (id: string) => void
  onOpenCreator: (id: string) => void
}

export function PodcastCard({ podcast, onOpenPodcast, onOpenCreator }: PodcastCardProps) {
  const hasNew = podcast.episodes.some((episode) => podcastEpisodeFlags(episode).newEpisode)
  return (
    <article className="podcast-card">
      <button
        type="button"
        className="podcast-card-open"
        onClick={() => onOpenPodcast(podcast.id)}
        title={`Open ${podcast.title}`}
      >
        <span className="podcast-card-art">
          {podcast.imageUrl ? (
            <img src={imageProxyUrl(podcast.imageUrl)} alt="" loading="lazy" draggable={false} />
          ) : (
            <Icon name="podcast" size={34} />
          )}
        </span>
        <span className="podcast-card-title">{podcast.title}</span>
        <span className="podcast-card-meta">{formatCount(podcast.episodes.length, 'episode')}</span>
      </button>
      <div className="podcast-card-foot">
        <span className="podcast-flags">
          <span className="podcast-flag">Podcast</span>
          {hasNew && <span className="podcast-flag is-new">New episodes</span>}
        </span>
        <button
          type="button"
          className="podcast-creator-chip"
          onClick={() => onOpenCreator(creatorIdFor(podcast.creator))}
          title={`Creator page: ${podcast.creator}`}
        >
          <Icon name="artists" size={13} />
          <span>{podcast.creator}</span>
        </button>
      </div>
    </article>
  )
}
