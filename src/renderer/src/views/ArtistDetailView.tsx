import { useEffect, useState } from 'react'
import type { ArtistDetail, ArtistProfile, Song } from '../../../shared/types'
import { AlbumCard } from '../components/AlbumCard'
import { ArtistAvatar } from '../components/ArtistAvatar'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { formatBigNumber, formatCount, imageProxyUrl } from '../format'

interface ArtistDetailViewProps {
  artistId: string
  onBack: () => void
  onOpenAlbum: (id: string) => void
  onPlay: (songs: Song[], startIndex: number) => void
}

export function ArtistDetailView({ artistId, onBack, onOpenAlbum, onPlay }: ArtistDetailViewProps) {
  const [detail, setDetail] = useState<ArtistDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [starError, setStarError] = useState<string | null>(null)
  const [starBusy, setStarBusy] = useState(false)
  const [profile, setProfile] = useState<ArtistProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [playBusy, setPlayBusy] = useState(false)
  const [playError, setPlayError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setDetail(null)
    setProfile(null)
    setImageFailed(false)

    window.tosho
      .getArtist(artistId)
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load this artist.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [artistId, reloadKey])

  const artistName = detail?.artist.name ?? ''

  useEffect(() => {
    if (!artistName) return
    let cancelled = false
    setProfileLoading(true)
    setProfile(null)
    setImageFailed(false)
    window.tosho
      .getArtistProfile(artistId, artistName)
      .then((result) => {
        if (!cancelled) setProfile(result)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [artistId, artistName])

  async function handlePlayArtist(): Promise<void> {
    if (!detail || playBusy) return
    setPlayBusy(true)
    setPlayError(null)
    try {
      const library = await window.tosho.getLibrarySongs()
      const songs = library
        .filter((song) => song.artistId === detail.artist.id || song.artist === detail.artist.name)
        .sort((a, b) => a.album.localeCompare(b.album) || (a.track ?? 0) - (b.track ?? 0))
      if (songs.length === 0) throw new Error('Navidrome has no songs for this artist.')
      onPlay(songs, 0)
    } catch (reason) {
      setPlayError(reason instanceof Error ? reason.message : 'Could not start this artist.')
    } finally {
      setPlayBusy(false)
    }
  }

  async function handleToggleStar(): Promise<void> {
    if (!detail || starBusy) return
    const next = !detail.artist.starred
    setStarBusy(true)
    setStarError(null)
    try {
      await window.tosho.setStar({ id: detail.artist.id, kind: 'artist', starred: next })
      setDetail((current) =>
        current ? { ...current, artist: { ...current.artist, starred: next } } : current
      )
    } catch (reason) {
      setStarError(reason instanceof Error ? reason.message : 'Could not change this favorite.')
    } finally {
      setStarBusy(false)
    }
  }

  return (
    <section className="page detail-page" aria-label="Artist">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading artist…</span>
        </div>
      ) : error || !detail ? (
        <StatePanel
          tone="error"
          title="Could not load this artist"
          message={error ?? 'The artist was not found.'}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : (
        <>
          <header className="artist-hero">
            <ArtistAvatar artist={detail.artist} className="artist-hero-avatar" />
            <div className="artist-hero-info">
              <p className="eyebrow">Artist</p>
              <h1>{detail.artist.name}</h1>
              <p className="detail-meta">
                {formatCount(detail.albums.length || detail.artist.albumCount, 'album')}
              </p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void handlePlayArtist()}
                  disabled={playBusy}
                >
                  <Icon name={playBusy ? 'spinner' : 'play'} size={17} className={playBusy ? 'icon-spin' : undefined} />
                  <span>{playBusy ? 'Gathering songs…' : 'Play artist'}</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost star-toggle${detail.artist.starred ? ' is-on' : ''}`}
                  onClick={() => void handleToggleStar()}
                  disabled={starBusy}
                  aria-pressed={Boolean(detail.artist.starred)}
                  title={
                    detail.artist.starred
                      ? 'Remove artist from favorites'
                      : 'Add artist to favorites'
                  }
                >
                  <Icon name="star" size={17} />
                  <span>{detail.artist.starred ? 'In favorites' : 'Favorite'}</span>
                </button>
              </div>
              {starError && (
                <div className="form-error" role="alert">
                  <Icon name="alert" size={17} />
                  <span>{starError}</span>
                </div>
              )}
              {playError && (
                <div className="form-error" role="alert">
                  <Icon name="alert" size={17} />
                  <span>{playError}</span>
                </div>
              )}
            </div>
          </header>

          <section className="artist-profile" aria-label="About this artist">
            <div className="artist-profile-media">
              {profile?.imageUrl && !imageFailed ? (
                <img
                  className="artist-profile-image artist-profile-photo"
                  src={imageProxyUrl(profile.imageUrl)}
                  alt={`${detail.artist.name} photo`}
                  width={160}
                  height={160}
                  draggable={false}
                  loading="lazy"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <ArtistAvatar
                  artist={detail.artist}
                  className="artist-profile-image artist-profile-avatar"
                />
              )}
            </div>

            <div className="artist-profile-body">
              <p className="eyebrow">About the artist</p>
              {profileLoading ? (
                <div className="artist-profile-loading" role="status">
                  <Icon name="spinner" size={18} className="icon-spin" />
                  <span>Looking up biography and photos…</span>
                </div>
              ) : profile && (profile.bio || profile.genres.length > 0 || profile.sourceUrl) ? (
                <>
                  {profile.genres.length > 0 && (
                    <div className="chip-row artist-genres">
                      {profile.genres.slice(0, 6).map((genre) => (
                        <span className="genre-chip is-static" key={genre}>
                          {genre}
                        </span>
                      ))}
                    </div>
                  )}
                  {profile.bio ? (
                    profile.bio
                      .split(/\n{2,}/)
                      .filter(Boolean)
                      .map((paragraph, index) => (
                        <p className="artist-bio" key={index}>
                          {paragraph}
                        </p>
                      ))
                  ) : (
                    <p className="artist-bio is-muted">No biography was found for this artist yet.</p>
                  )}
                  <div className="artist-profile-meta">
                    {profile.followers !== null && (
                      <span>{formatBigNumber(profile.followers)} Spotify followers</span>
                    )}
                    {profile.popularity !== null && (
                      <span>Spotify popularity {profile.popularity}/100</span>
                    )}
                    {profile.source && <span>Source: {profile.source}</span>}
                  </div>
                  {profile.sourceUrl && (
                    <div className="hero-actions">
                      <button
                        type="button"
                        className="btn-ghost btn-small"
                        onClick={() => {
                          const url = profile.sourceUrl
                          if (url) void window.tosho.openExternal(url).catch(() => undefined)
                        }}
                      >
                        <Icon name="import" size={15} />
                        <span>Open official page</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="empty-note">
                  {document.documentElement.classList.contains('is-ios')
                    ? 'No biography or image was found from Wikipedia or Navidrome.'
                    : 'No biography or image was found from Spotify, Wikipedia or Navidrome. Add Spotify keys in Settings › Imports for richer artist details.'}
                </p>
              )}
            </div>
          </section>

          {detail.albums.length === 0 ? (
            <StatePanel
              title="No albums"
              message="Navidrome did not return any albums for this artist."
            />
          ) : (
            <div className="album-grid">
              {detail.albums.map((album) => (
                <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
