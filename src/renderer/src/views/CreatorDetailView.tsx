import type { CSSProperties } from 'react'
import type { Podcast } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { PodcastCard } from '../components/PodcastCard'
import { StatePanel } from '../components/StatePanel'
import { formatCount, imageProxyUrl } from '../format'
import { podcastCreatorFlags } from '../flags'
import { findPodcastCreator, formatEpisodeDate } from '../podcasts'

interface CreatorDetailViewProps {
  creatorId: string
  podcasts: Podcast[]
  onBack: () => void
  onOpenPodcast: (id: string) => void
  onOpenCreator: (id: string) => void
}

function hueFor(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 360
  return hash
}

export function CreatorDetailView({
  creatorId,
  podcasts,
  onBack,
  onOpenPodcast,
  onOpenCreator
}: CreatorDetailViewProps) {
  const creator = findPodcastCreator(creatorId, podcasts)
  if (!creator) {
    return (
      <section className="page detail-page podcast-creator-page" aria-label="Podcast creator">
        <div className="detail-topbar">
          <button type="button" className="back-btn" onClick={onBack}>
            <Icon name="back" size={17} />
            <span>Back</span>
          </button>
        </div>
        <StatePanel
          tone="error"
          title="Creator not found"
          message="No saved podcast has this creator. The podcast may have been removed."
          actionLabel="Back to podcasts"
          onAction={onBack}
        />
      </section>
    )
  }

  const shows = podcasts.filter((podcast) => creator.podcastIds.includes(podcast.id))
  const flags = podcastCreatorFlags(creator, podcasts)
  const cover = shows.find((podcast) => podcast.imageUrl)?.imageUrl ?? null
  const latest = formatEpisodeDate(creator.latestPublishedAt)
  const chips = [
    flags.podcastCreator ? 'Podcast creator' : null,
    flags.newEpisodes ? 'New episodes' : null,
    flags.multipleShows ? 'Multiple shows' : null,
    flags.explicit ? 'Explicit' : null
  ].filter((value): value is string => value !== null)

  return (
    <section
      className="page detail-page podcast-creator-page"
      aria-label={`Podcast creator: ${creator.name}`}
      style={{ '--podcast-hue': hueFor(creator.id) } as CSSProperties}
    >
      <header className="podcast-hero podcast-creator-hero">
        <div className="detail-topbar podcast-hero-top">
          <button type="button" className="back-btn" onClick={onBack}>
            <Icon name="back" size={17} />
            <span>Back</span>
          </button>
        </div>
        <div className="podcast-hero-inner">
          <div className="podcast-hero-cover is-creator">
            {cover ? (
              <img src={imageProxyUrl(cover)} alt="" width={160} height={160} draggable={false} />
            ) : (
              <Icon name="artists" size={64} />
            )}
          </div>
          <div className="podcast-hero-info">
            <p className="eyebrow">Podcast creator</p>
            <h1>{creator.name}</h1>
            <p className="podcast-hero-meta">
              {formatCount(shows.length, 'show')} · {formatCount(creator.episodeCount, 'episode')}
              {latest ? ` · Latest ${latest}` : ''}
            </p>
            <div className="podcast-chips podcast-creator-flags">
              {chips.map((chip) => (
                <span
                  key={chip}
                  className={`podcast-chip${chip === 'Podcast creator' ? ' is-flag' : ''}${
                    chip === 'New episodes' ? ' is-new' : ''
                  }`}
                >
                  {chip === 'Podcast creator' && <Icon name="podcast" size={12} />}
                  {chip}
                </span>
              ))}
              {creator.categories.map((category) => (
                <span key={category} className="podcast-chip">
                  {category}
                </span>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="podcast-creator-body">
        <section className="home-section" aria-label={`Shows by ${creator.name}`}>
          <div className="section-head">
            <h2>Shows by {creator.name}</h2>
          </div>
          <div className="podcast-grid">
            {shows.map((podcast) => (
              <PodcastCard
                key={podcast.id}
                podcast={podcast}
                onOpenPodcast={onOpenPodcast}
                onOpenCreator={onOpenCreator}
              />
            ))}
          </div>
        </section>

        <section className="podcast-creator-notes" aria-label="Creator flags">
          <h2>Creator flags</h2>
          <p className="setting-hint">Tosho sets these flags for every podcast creator from the saved feeds.</p>
          <ul className="podcast-flag-list">
            <li className={flags.podcastCreator ? 'is-on' : ''}>
              <strong>Podcast creator</strong>
              <span>This creator makes at least one saved podcast.</span>
            </li>
            <li className={flags.newEpisodes ? 'is-on' : ''}>
              <strong>New episodes</strong>
              <span>At least one episode came out in the last 14 days and is not played.</span>
            </li>
            <li className={flags.multipleShows ? 'is-on' : ''}>
              <strong>Multiple shows</strong>
              <span>This creator has more than one saved show in your list.</span>
            </li>
            <li className={flags.explicit ? 'is-on' : ''}>
              <strong>Explicit</strong>
              <span>At least one show from this creator marks its episodes as explicit.</span>
            </li>
          </ul>
        </section>
      </div>
    </section>
  )
}
