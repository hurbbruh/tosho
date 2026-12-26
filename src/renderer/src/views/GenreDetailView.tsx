import { useEffect, useMemo, useState } from 'react'
import type { Song } from '../../../shared/types'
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

interface GenreDetailViewProps {
  genre: string
  onBack: () => void
  onPlay: PlayRequest
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
}

export function GenreDetailView({
  genre,
  onBack,
  onPlay,
  currentSongId,
  isPlaying,
  enableRandomMix
}: GenreDetailViewProps) {
  const [songs, setSongs] = useState<Song[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const sortedSongs = useMemo(() => sortSongs(songs, sort, stats), [songs, sort, stats])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSongs([])
    window.tosho
      .getSongsByGenre(genre)
      .then((list) => {
        if (!cancelled) setSongs(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load this genre.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [genre, reloadKey])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setSongs((list) => list.map((song) => (song.id === songId ? { ...song, starred: starredNow } : song)))
    })
  }, [])

  function handleStar(songId: string, starred: boolean): void {
    window.tosho
      .setStar({ id: songId, kind: 'song', starred })
      .then(() => setSongs((list) => list.map((song) => (song.id === songId ? { ...song, starred } : song))))
      .catch(() => undefined)
  }

  return (
    <section className="page detail-page" aria-label="Genre">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      <header className="page-head">
        <div>
          <p className="eyebrow">Genre</p>
          <h1>{genre}</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading tracks…'
              : error
                ? 'This genre could not be loaded.'
                : `${formatCount(songs.length, 'track')} in this genre`}
          </p>
        </div>
        {!loading && !error && songs.length > 0 && (
          <div className="section-actions">
            <button type="button" className="btn-primary" onClick={() => onPlay(sortedSongs, 0)}>
              <Icon name="play" size={17} />
              <span>Play genre</span>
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

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading tracks…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load this genre"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : songs.length === 0 ? (
        <StatePanel title="No tracks" message="Navidrome did not return any tracks for this genre." />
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
                showAlbum
                onStarChange={handleStar}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
