import { useEffect, useMemo, useState } from 'react'
import type { AlbumDetail, Song } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { InstallButton } from '../components/InstallButton'
import { SongSortBar } from '../components/SongSortBar'
import { StatePanel } from '../components/StatePanel'
import { TrackRow } from '../components/TrackRow'
import { formatCount, formatTotalDuration } from '../format'
import { DEFAULT_SONG_SORT, sortSongs } from '../sort'
import type { SongSortState } from '../sort'
import { onStarChanged } from '../starEvents'
import { useStats } from '../stats'
import type { StartOptions } from '../usePlayer'

interface AlbumDetailViewProps {
  albumId: string
  onBack: () => void
  onOpenArtist: (id: string) => void
  onPlay: (songs: Song[], startIndex: number, options?: StartOptions) => void
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
}

export function AlbumDetailView({
  albumId,
  onBack,
  onOpenArtist,
  onPlay,
  currentSongId,
  isPlaying,
  enableRandomMix
}: AlbumDetailViewProps) {
  const [detail, setDetail] = useState<AlbumDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setDetail(null)

    window.tosho
      .getAlbum(albumId)
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load this album.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [albumId, reloadKey])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setDetail((current) =>
        current
          ? {
              ...current,
              songs: current.songs.map((song) => (song.id === songId ? { ...song, starred: starredNow } : song))
            }
          : current
      )
    })
  }, [])

  return (
    <section className="page detail-page" aria-label="Album">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      {loading ? (
        <div className="album-hero" aria-hidden="true">
          <div className="skeleton skeleton-hero-cover" />
          <div className="album-hero-info">
            <div className="skeleton skeleton-line skeleton-line-tiny" />
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line skeleton-line-mid" />
            <div className="skeleton skeleton-line skeleton-line-short" />
          </div>
        </div>
      ) : error || !detail ? (
        <StatePanel
          tone="error"
          title="Could not load this album"
          message={error ?? 'The album was not found.'}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : (
        <AlbumContent
          detail={detail}
          onOpenArtist={onOpenArtist}
          onPlay={onPlay}
          currentSongId={currentSongId}
          isPlaying={isPlaying}
          enableRandomMix={enableRandomMix}
        />
      )}
    </section>
  )
}

interface AlbumContentProps {
  detail: AlbumDetail
  onOpenArtist: (id: string) => void
  onPlay: (songs: Song[], startIndex: number, options?: StartOptions) => void
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
}

function AlbumContent({
  detail,
  onOpenArtist,
  onPlay,
  currentSongId,
  isPlaying,
  enableRandomMix
}: AlbumContentProps) {
  const { album, songs } = detail
  const [starred, setStarred] = useState(Boolean(album.starred))
  const [starError, setStarError] = useState<string | null>(null)
  const [starBusy, setStarBusy] = useState(false)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const sortedSongs = useMemo(() => sortSongs(songs, sort, stats), [songs, sort, stats])

  async function handleToggleStar(): Promise<void> {
    if (starBusy) return
    const next = !starred
    setStarBusy(true)
    setStarError(null)
    try {
      await window.tosho.setStar({ id: album.id, kind: 'album', starred: next })
      setStarred(next)
    } catch (reason) {
      setStarError(reason instanceof Error ? reason.message : 'Could not change this favorite.')
    } finally {
      setStarBusy(false)
    }
  }
  const artistId = album.artistId
  const totalDuration = album.duration || songs.reduce((sum, song) => sum + song.duration, 0)
  const summary = [
    album.year ? String(album.year) : null,
    formatCount(album.songCount || songs.length, 'track'),
    formatTotalDuration(totalDuration)
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <header className="album-hero">
        <Cover
          id={album.coverArt}
          className="album-hero-cover"
          size={700}
          alt={`${album.name} cover`}
        />
        <div className="album-hero-info">
          <p className="eyebrow">Album{album.genre ? ` · ${album.genre}` : ''}</p>
          <h1>{album.name}</h1>
          <p className="detail-credit">
            {artistId ? (
              <button type="button" className="inline-link" onClick={() => onOpenArtist(artistId)}>
                {album.artist}
              </button>
            ) : (
              album.artist
            )}
          </p>
          <p className="detail-meta">{summary}</p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => onPlay(sortedSongs, 0)}
              disabled={songs.length === 0}
            >
              <Icon name="play" size={18} />
              <span>Play album</span>
            </button>
            {enableRandomMix && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onPlay(sortedSongs, -1, { shuffle: true, randomStart: true })}
                disabled={songs.length === 0}
                title="Start on a random track and shuffle the album"
              >
                <Icon name="shuffle" size={17} />
                <span>Random mix</span>
              </button>
            )}
            <button
              type="button"
              className={`btn-ghost star-toggle${starred ? ' is-on' : ''}`}
              onClick={() => void handleToggleStar()}
              disabled={starBusy}
              aria-pressed={starred}
              title={starred ? 'Remove album from favorites' : 'Add album to favorites'}
            >
              <Icon name="star" size={17} />
              <span>{starred ? 'In favorites' : 'Favorite'}</span>
            </button>
            {songs.length > 0 && <InstallButton songs={sortedSongs} label="Install album" />}
          </div>
          {starError && (
            <div className="form-error" role="alert">
              <Icon name="alert" size={17} />
              <span>{starError}</span>
            </div>
          )}
        </div>
      </header>

      {songs.length === 0 ? (
        <StatePanel
          title="No tracks"
          message="Navidrome did not return any tracks for this album."
        />
      ) : (
        <>
          <SongSortBar sort={sort} onChange={setSort} />
          <div className="track-list">
            {sortedSongs.map((song, index) => (
              <TrackRow
                key={`${song.id}-${index}`}
                song={song}
                index={index}
                isCurrent={currentSongId === song.id}
                isPlaying={isPlaying}
                onPlay={() => onPlay(sortedSongs, index)}
              />
            ))}
          </div>
        </>
      )}
    </>
  )
}
