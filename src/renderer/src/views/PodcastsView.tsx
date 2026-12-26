import { useState } from 'react'
import type { Podcast } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { PodcastCard } from '../components/PodcastCard'
import { StatePanel } from '../components/StatePanel'
import { formatCount } from '../format'

interface PodcastsViewProps {
  podcasts: Podcast[]
  loading: boolean
  error: string | null
  onRetry: () => void
  onOpenPodcast: (id: string) => void
  onOpenCreator: (id: string) => void
  onChanged: () => Promise<void> | void
}

function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
  }
  return 'Could not add this podcast.'
}

export function PodcastsView({
  podcasts,
  loading,
  error,
  onRetry,
  onOpenPodcast,
  onOpenCreator,
  onChanged
}: PodcastsViewProps) {
  const [feedUrl, setFeedUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [addNotice, setAddNotice] = useState<string | null>(null)

  const followed = podcasts.filter((podcast) => podcast.followed)
  const others = podcasts.filter((podcast) => !podcast.followed)
  const episodeTotal = podcasts.reduce((sum, podcast) => sum + podcast.episodes.length, 0)

  const addPodcast = async (): Promise<void> => {
    const url = feedUrl.trim()
    if (!url || adding) return
    setAdding(true)
    setAddError(null)
    setAddNotice(null)
    try {
      const podcast = await window.tosho.addPodcast(url)
      setFeedUrl('')
      setAddNotice(`Added ${podcast.title} with ${formatCount(podcast.episodes.length, 'episode')}.`)
      await onChanged()
    } catch (caught) {
      setAddError(errorText(caught))
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="page podcasts-page" aria-labelledby="podcasts-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1 id="podcasts-title">Podcasts</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your podcasts…'
              : `${formatCount(podcasts.length, 'podcast')} · ${formatCount(episodeTotal, 'episode')}`}
          </p>
        </div>
      </header>

      <form
        className="podcast-add-form"
        onSubmit={(event) => {
          event.preventDefault()
          void addPodcast()
        }}
      >
        <label className="podcast-add-label" htmlFor="podcast-feed-url">
          Add a podcast from its RSS feed
        </label>
        <div className="podcast-add-row">
          <input
            id="podcast-feed-url"
            className="podcast-add-input"
            type="url"
            placeholder="https://example.com/podcast/feed.xml"
            value={feedUrl}
            onChange={(event) => setFeedUrl(event.target.value)}
            disabled={adding}
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className="btn-primary btn-small" disabled={adding || !feedUrl.trim()}>
            {adding ? 'Checking feed…' : 'Add podcast'}
          </button>
        </div>
        {addError && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{addError}</span>
          </p>
        )}
        {addNotice && (
          <p className="podcast-add-notice" role="status">
            {addNotice}
          </p>
        )}
        <p className="setting-hint">
          Paste the RSS feed address of a podcast. Tosho reads the show name, creator, cover and episodes from
          the feed. New episodes need one click on Refresh on the podcast page.
        </p>
      </form>

      {loading ? (
        <div className="detail-loading">
          <Icon name="podcast" size={20} />
          <span>Loading podcasts…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load your podcasts"
          message={error}
          actionLabel="Try again"
          onAction={onRetry}
        />
      ) : podcasts.length === 0 ? (
        <StatePanel
          title="No podcasts yet"
          message="Add a podcast with its RSS feed address above. It shows up here with its episodes, in the same way as a music show."
        />
      ) : (
        <>
          {followed.length > 0 && (
            <section className="home-section" aria-label="Followed podcasts">
              <div className="section-head">
                <h2>Following</h2>
              </div>
              <div className="podcast-grid">
                {followed.map((podcast) => (
                  <PodcastCard
                    key={podcast.id}
                    podcast={podcast}
                    onOpenPodcast={onOpenPodcast}
                    onOpenCreator={onOpenCreator}
                  />
                ))}
              </div>
            </section>
          )}
          {others.length > 0 && (
            <section className="home-section" aria-label="Podcasts you do not follow">
              <div className="section-head">
                <h2>Not followed</h2>
              </div>
              <div className="podcast-grid">
                {others.map((podcast) => (
                  <PodcastCard
                    key={podcast.id}
                    podcast={podcast}
                    onOpenPodcast={onOpenPodcast}
                    onOpenCreator={onOpenCreator}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  )
}
