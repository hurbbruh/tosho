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

interface TracksViewProps {
  onPlay: PlayRequest
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
}

const MAX_ROWS = 500

export function TracksView({ onPlay, currentSongId, isPlaying, enableRandomMix }: TracksViewProps) {
  const [songs, setSongs] = useState<Song[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const sorted = useMemo(() => sortSongs(songs, sort, stats), [songs, sort, stats])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    window.tosho
      .getLibrarySongs()
      .then((list) => {
        if (!cancelled) setSongs(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load tracks.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function handleStar(songId: string, starred: boolean): void {
    window.tosho
      .setStar({ id: songId, kind: 'song', starred })
      .then(() => setSongs((list) => list.map((song) => (song.id === songId ? { ...song, starred } : song))))
      .catch(() => undefined)
  }

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setSongs((list) => list.map((song) => (song.id === songId ? { ...song, starred: starredNow } : song)))
    })
  }, [])

  const visible = sorted.slice(0, MAX_ROWS)

  return (
    <section className="page" aria-labelledby="tracks-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1 id="tracks-title">Tracks</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your tracks…'
              : error
                ? 'Your tracks could not be loaded.'
                : `${formatCount(songs.length, 'track')} in your library`}
          </p>
        </div>
        {!loading && !error && songs.length > 0 && (
          <div className="section-actions">
            <button type="button" className="btn-primary" onClick={() => onPlay(sorted, 0)}>
              <Icon name="play" size={17} />
              <span>Play all</span>
            </button>
            {enableRandomMix && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onPlay(sorted, 0, { shuffle: true, randomStart: true })}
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
          title="Could not load tracks"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : songs.length === 0 ? (
        <StatePanel
          title="No tracks yet"
          message="Add music to your Navidrome library and run a scan. Your tracks will show up here."
        />
      ) : (
        <>
          <SongSortBar sort={sort} onChange={setSort} />
          <div className="track-list">
            {visible.map((song, index) => (
              <TrackRow
                key={song.id}
                song={song}
                index={index}
                isCurrent={currentSongId === song.id}
                isPlaying={isPlaying}
                onPlay={() => onPlay(sorted, index)}
                showAlbum
                onStarChange={handleStar}
              />
            ))}
          </div>
          {songs.length > MAX_ROWS && (
            <p className="empty-note">
              Showing the first {MAX_ROWS} of {songs.length} tracks. Play all still uses the full list.
            </p>
          )}
        </>
      )}
    </section>
  )
}
