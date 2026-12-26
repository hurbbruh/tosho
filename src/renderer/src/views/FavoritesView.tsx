import { useEffect, useMemo, useState } from 'react'
import type { Song, Starred } from '../../../shared/types'
import { AlbumCard } from '../components/AlbumCard'
import { ArtistAvatar } from '../components/ArtistAvatar'
import { Icon } from '../components/Icon'
import { SongSortBar } from '../components/SongSortBar'
import { StatePanel } from '../components/StatePanel'
import { TrackRow } from '../components/TrackRow'
import { formatCount } from '../format'
import { DEFAULT_SONG_SORT, sortSongs } from '../sort'
import type { SongSortState } from '../sort'
import { onStarChanged } from '../starEvents'
import { useStats } from '../stats'
import type { StartOptions } from '../usePlayer'

type PlayRequest = (songs: Song[], startIndex: number, options?: StartOptions) => void

interface FavoritesViewProps {
  onOpenAlbum: (id: string) => void
  onOpenArtist: (id: string) => void
  onPlay: PlayRequest
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
}

export function FavoritesView({
  onOpenAlbum,
  onOpenArtist,
  onPlay,
  currentSongId,
  isPlaying,
  enableRandomMix
}: FavoritesViewProps) {
  const [starred, setStarred] = useState<Starred | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [starError, setStarError] = useState<string | null>(null)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const sortedSongs = useMemo(() => sortSongs(starred?.songs ?? [], sort, stats), [starred, sort, stats])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    window.tosho
      .getStarred()
      .then((result) => {
        if (!cancelled) setStarred(result)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load favorites.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setStarred((current) => {
        if (!current) return current
        if (!starredNow) return { ...current, songs: current.songs.filter((song) => song.id !== songId) }
        return {
          ...current,
          songs: current.songs.map((song) => (song.id === songId ? { ...song, starred: true } : song))
        }
      })
    })
  }, [])

  async function handleSongStar(songId: string, starredNow: boolean): Promise<void> {
    setStarError(null)
    try {
      await window.tosho.setStar({ id: songId, kind: 'song', starred: starredNow })
      setStarred((current) =>
        current
          ? { ...current, songs: current.songs.filter((song) => song.id !== songId) }
          : current
      )
    } catch (reason) {
      setStarError(reason instanceof Error ? reason.message : 'Could not change this favorite.')
    }
  }

  const hasAny =
    starred && (starred.songs.length > 0 || starred.albums.length > 0 || starred.artists.length > 0)

  return (
    <section className="page" aria-labelledby="favorites-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1 id="favorites-title">Favorites</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your favorites…'
              : error
                ? 'Your favorites could not be loaded.'
                : starred
                  ? `${formatCount(starred.songs.length, 'song')} · ${formatCount(starred.albums.length, 'album')} · ${formatCount(starred.artists.length, 'artist')}`
                  : ''}
          </p>
        </div>
        {!loading && !error && starred && starred.songs.length > 0 && (
          <div className="section-actions">
            <button type="button" className="btn-primary" onClick={() => onPlay(sortedSongs, 0)}>
              <Icon name="play" size={17} />
              <span>Play favorites</span>
            </button>
            {enableRandomMix && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onPlay(sortedSongs, 0, { shuffle: true, randomStart: true })}
              >
                <Icon name="shuffle" size={17} />
                <span>Random mix</span>
              </button>
            )}
          </div>
        )}
      </header>

      {starError && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={17} />
          <span>{starError}</span>
        </div>
      )}

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading favorites…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load favorites"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : !starred || !hasAny ? (
        <StatePanel
          title="No favorites yet"
          message="Press the star on a song, album or artist. Favorites are stored on your Navidrome server and show up here."
        />
      ) : (
        <>
          {starred.songs.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>Favorite songs</h2>
              </div>
              <SongSortBar sort={sort} onChange={setSort} />
              <div className="track-list">
                {sortedSongs.map((song, index) => (
                  <TrackRow
                    key={song.id}
                    song={{ ...song, starred: true }}
                    index={index}
                    isCurrent={currentSongId === song.id}
                    isPlaying={isPlaying}
                    onPlay={() => onPlay(sortedSongs, index)}
                    showAlbum
                    onStarChange={(id, value) => void handleSongStar(id, value)}
                  />
                ))}
              </div>
            </section>
          )}

          {starred.albums.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>Favorite albums</h2>
              </div>
              <div className="album-grid">
                {starred.albums.map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            </section>
          )}

          {starred.artists.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <h2>Favorite artists</h2>
              </div>
              <div className="artist-grid">
                {starred.artists.map((artist) => (
                  <button
                    type="button"
                    className="artist-card"
                    key={artist.id}
                    onClick={() => onOpenArtist(artist.id)}
                  >
                    <span className="artist-avatar-wrap">
                      <ArtistAvatar artist={artist} className="artist-card-avatar" />
                    </span>
                    <span className="artist-name">{artist.name}</span>
                    <span className="artist-meta">{formatCount(artist.albumCount, 'album')}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  )
}
