import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Podcast, PodcastEpisode } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { formatCount, imageProxyUrl } from '../format'
import { podcastEpisodeFlags } from '../flags'
import {
  creatorIdFor,
  formatEpisodeDate,
  formatEpisodeDuration,
  podcastHue
} from '../podcasts'

interface PodcastDetailViewProps {
  podcastId: string
  podcasts: Podcast[]
  loading: boolean
  onBack: () => void
  onOpenCreator: (id: string) => void
  onChanged: () => Promise<void> | void
  onPlayEpisode: (podcast: Podcast, episode: PodcastEpisode) => void
  currentSongId: string | null
  isPlaying: boolean
}

function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
  }
  return 'Something went wrong. Try again.'
}

type SortOrder = 'newest' | 'oldest'

export function PodcastDetailView({
  podcastId,
  podcasts,
  loading,
  onBack,
  onOpenCreator,
  onChanged,
  onPlayEpisode,
  currentSongId,
  isPlaying
}: PodcastDetailViewProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortOrder>('newest')
  const [busy, setBusy] = useState<'follow' | 'refresh' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const podcast = podcasts.find((item) => item.id === podcastId) ?? null

  useEffect(() => {
    setQuery('')
    setActionError(null)
  }, [podcastId])

  const episodes = useMemo(() => {
    if (!podcast) return []
    const needle = query.trim().toLowerCase()
    const list = podcast.episodes.filter((episode) => {
      if (!needle) return true
      return [episode.title, episode.description].some((value) => value.toLowerCase().includes(needle))
    })
    return [...list].sort((a, b) => {
      const diff = (a.publishedAt ?? 0) - (b.publishedAt ?? 0)
      return sort === 'newest' ? -diff : diff
    })
  }, [podcast, query, sort])

  if (!podcast) {
    return (
      <section className="page detail-page podcast-page" aria-label="Podcast">
        <div className="detail-topbar">
          <button type="button" className="back-btn" onClick={onBack}>
            <Icon name="back" size={17} />
            <span>Back</span>
          </button>
        </div>
        {loading ? (
          <div className="detail-loading">
            <Icon name="podcast" size={20} />
            <span>Loading podcast…</span>
          </div>
        ) : (
          <StatePanel
            tone="error"
            title="Podcast not found"
            message="This podcast is not in your list. It may have been removed."
            actionLabel="Back to podcasts"
            onAction={onBack}
          />
        )}
      </section>
    )
  }

  const toggleFollow = async (): Promise<void> => {
    if (busy) return
    setBusy('follow')
    setActionError(null)
    try {
      await window.tosho.setPodcastFollowed(podcast.id, !podcast.followed)
      await onChanged()
    } catch (caught) {
      setActionError(errorText(caught))
    } finally {
      setBusy(null)
    }
  }

  const refresh = async (): Promise<void> => {
    if (busy) return
    setBusy('refresh')
    setActionError(null)
    try {
      await window.tosho.refreshPodcast(podcast.id)
      await onChanged()
    } catch (caught) {
      setActionError(errorText(caught))
    } finally {
      setBusy(null)
    }
  }

  const lastFetched = podcast.lastFetchedAt
    ? new Date(podcast.lastFetchedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      })
    : null

  return (
    <section
      className="page detail-page podcast-page"
      aria-label={`Podcast: ${podcast.title}`}
      style={{ '--podcast-hue': podcastHue(podcast) } as CSSProperties}
    >
      <header className="podcast-hero">
        <div className="detail-topbar podcast-hero-top">
          <button type="button" className="back-btn" onClick={onBack}>
            <Icon name="back" size={17} />
            <span>Back to podcasts</span>
          </button>
        </div>
        <div className="podcast-hero-inner">
          <div className="podcast-hero-cover">
            {podcast.imageUrl ? (
              <img src={imageProxyUrl(podcast.imageUrl)} alt={`${podcast.title} cover`} width={300} height={300} draggable={false} />
            ) : (
              <Icon name="podcast" size={64} />
            )}
          </div>
          <div className="podcast-hero-info">
            <p className="eyebrow">Podcast{podcast.explicit ? ' · Explicit' : ''}</p>
            <h1>{podcast.title}</h1>
            <button
              type="button"
              className="podcast-hero-creator"
              onClick={() => onOpenCreator(creatorIdFor(podcast.creator))}
              title={`Open the creator page for ${podcast.creator}`}
            >
              {podcast.creator}
            </button>
            <div className="podcast-hero-actions">
              <button
                type="button"
                className={`podcast-follow-btn${podcast.followed ? ' is-on' : ''}`}
                onClick={() => void toggleFollow()}
                disabled={busy !== null}
                aria-pressed={podcast.followed}
              >
                {busy === 'follow' ? 'Saving…' : podcast.followed ? 'Following' : 'Follow'}
              </button>
              <button
                type="button"
                className="podcast-ghost-btn"
                onClick={() => void refresh()}
                disabled={busy !== null}
                title="Get the newest episodes from the feed"
              >
                {busy === 'refresh' ? 'Refreshing…' : 'Refresh episodes'}
              </button>
              {lastFetched && <span className="podcast-hero-updated">Updated {lastFetched}</span>}
            </div>
            {actionError && (
              <p className="form-error podcast-hero-error" role="alert">
                <Icon name="alert" size={17} />
                <span>{actionError}</span>
              </p>
            )}
          </div>
        </div>
      </header>

      <div className="podcast-body">
        <div className="podcast-main">
          <div className="podcast-list-head">
            <div className="podcast-list-title">
              <p className="eyebrow">All Episodes</p>
              <span className="podcast-list-count">
                {formatCount(episodes.length, 'episode')}
                {query.trim() && podcast.episodes.length !== episodes.length
                  ? ` of ${podcast.episodes.length}`
                  : ''}
              </span>
            </div>
            <div className="search-bar podcast-episode-search" role="search">
              <Icon name="search" size={16} />
              <input
                type="search"
                className="search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search episodes…"
                aria-label="Search episodes"
                spellCheck={false}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className="icon-btn search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear episode search"
                  title="Clear search"
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="podcast-sort-btn"
              onClick={() => setSort((current) => (current === 'newest' ? 'oldest' : 'newest'))}
              title="Change the episode order"
            >
              <span>{sort === 'newest' ? 'Newest to Oldest' : 'Oldest to Newest'}</span>
              <Icon name="down" size={14} />
            </button>
          </div>

          {episodes.length === 0 ? (
            <StatePanel
              title={query.trim() ? 'No episodes match your search' : 'No episodes yet'}
              message={
                query.trim()
                  ? 'Try a shorter word, or clear the search to see all episodes.'
                  : 'This feed has no episodes with an audio file. Press Refresh episodes to check the feed again.'
              }
              actionLabel={query.trim() ? 'Clear search' : undefined}
              onAction={query.trim() ? () => setQuery('') : undefined}
            />
          ) : (
            <div className="podcast-episodes">
              {episodes.map((episode) => {
                const flags = podcastEpisodeFlags(episode)
                const songId = `podcast-${episode.id}`
                const isCurrent = currentSongId === songId
                const art = episode.imageUrl ?? podcast.imageUrl
                const dateLabel = formatEpisodeDate(episode.publishedAt)
                const durationLabel = formatEpisodeDuration(episode.duration)
                const percent =
                  episode.duration && episode.position > 0
                    ? Math.min(100, Math.round((episode.position / episode.duration) * 100))
                    : null
                return (
                  <article key={episode.id} className={`podcast-episode${isCurrent ? ' is-current' : ''}`}>
                    <button
                      type="button"
                      className="podcast-episode-hit"
                      onClick={() => onPlayEpisode(podcast, episode)}
                      title={isCurrent && isPlaying ? `Pause ${episode.title}` : `Play ${episode.title}`}
                      aria-label={isCurrent && isPlaying ? `Pause ${episode.title}` : `Play ${episode.title}`}
                    >
                      <span className="podcast-episode-art">
                        {art ? (
                          <img src={imageProxyUrl(art)} alt="" width={64} height={64} loading="lazy" draggable={false} />
                        ) : (
                          <Icon name="podcast" size={24} />
                        )}
                        <span className="podcast-episode-play" aria-hidden="true">
                          <Icon name={isCurrent && isPlaying ? 'pause' : 'play'} size={15} />
                        </span>
                      </span>
                      <span className="podcast-episode-info">
                        <span className="podcast-episode-title">{episode.title}</span>
                        <span className="podcast-episode-show">{podcast.title}</span>
                        {episode.description && (
                          <span className="podcast-episode-desc">{episode.description}</span>
                        )}
                        <span className="podcast-episode-meta">
                          {[dateLabel, durationLabel].filter(Boolean).join(' · ') || 'Date unknown'}
                        </span>
                        <span className="podcast-episode-flags">
                          <span className="podcast-flag">Podcast</span>
                          {flags.newEpisode && <span className="podcast-flag is-new">New</span>}
                          {flags.finished && (
                            <span className="podcast-flag is-done">
                              <Icon name="check" size={11} />
                              Finished
                            </span>
                          )}
                          {flags.inProgress && !flags.finished && (
                            <span className="podcast-flag is-progress">
                              {percent !== null ? `${percent}% played` : 'In progress'}
                            </span>
                          )}
                          {!episode.played && !episode.finished && !flags.inProgress && !flags.newEpisode && (
                            <span className="podcast-flag is-quiet">Not played</span>
                          )}
                        </span>
                        {percent !== null && !flags.finished && (
                          <span className="podcast-episode-progress" aria-hidden="true">
                            <span style={{ width: `${percent}%` }} />
                          </span>
                        )}
                      </span>
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </div>

        <aside className="podcast-about" aria-label={`About ${podcast.title}`}>
          <h2>About</h2>
          <p className="podcast-about-text">
            {podcast.description || 'This podcast has no description in its feed.'}
          </p>
          <div className="podcast-chips">
            <span className="podcast-chip is-flag">
              <Icon name="podcast" size={12} />
              Podcast
            </span>
            {podcast.explicit && <span className="podcast-chip">Explicit</span>}
            {podcast.categories.map((category) => (
              <span key={category} className="podcast-chip">
                {category}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="podcast-creator-card"
            onClick={() => onOpenCreator(creatorIdFor(podcast.creator))}
            title={`Open the creator page for ${podcast.creator}`}
          >
            <span className="podcast-creator-card-icon">
              <Icon name="artists" size={18} />
            </span>
            <span className="podcast-creator-card-text">
              <strong>{podcast.creator}</strong>
              <small>Open creator page and flags</small>
            </span>
          </button>
          <p className="podcast-about-note">
            Feed:{' '}
            <span className="podcast-feed-url" title={podcast.feedUrl}>
              {podcast.feedUrl}
            </span>
          </p>
        </aside>
      </div>
    </section>
  )
}
