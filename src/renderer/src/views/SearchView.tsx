import { useEffect, useMemo, useRef, useState } from 'react'
import type { SearchResults } from '../../../shared/types'
import { AlbumCard } from '../components/AlbumCard'
import { ArtistAvatar } from '../components/ArtistAvatar'
import { Icon } from '../components/Icon'
import { SongSortBar } from '../components/SongSortBar'
import { TrackRow } from '../components/TrackRow'
import { formatCount } from '../format'
import { DEFAULT_SONG_SORT, sortSongs } from '../sort'
import type { SongSortState } from '../sort'
import { onStarChanged } from '../starEvents'
import { useStats } from '../stats'
import type { StartOptions } from '../usePlayer'

type PlayRequest = (songs: SearchResults['songs'], startIndex: number, options?: StartOptions) => void

interface SearchViewProps {
  onPlay: PlayRequest
  onOpenAlbum: (id: string) => void
  onOpenArtist: (id: string) => void
  currentSongId: string | null
  isPlaying: boolean
}

const EMPTY: SearchResults = { songs: [], albums: [], artists: [] }

export function SearchView({ onPlay, onOpenAlbum, onOpenArtist, currentSongId, isPlaying }: SearchViewProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResults>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const sortedSongs = useMemo(() => sortSongs(results.songs, sort, stats), [results.songs, sort, stats])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const text = query.trim()
    setError(null)
    if (!text) {
      setResults(EMPTY)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = window.setTimeout(() => {
      window.tosho
        .search(text)
        .then((found) => {
          if (!cancelled) setResults(found)
        })
        .catch((reason: unknown) => {
          if (!cancelled) {
            setError(reason instanceof Error ? reason.message : 'Could not search right now.')
            setResults(EMPTY)
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setResults((current) => ({
        ...current,
        songs: current.songs.map((song) => (song.id === songId ? { ...song, starred: starredNow } : song))
      }))
    })
  }, [])

  function handleStar(songId: string, starred: boolean): void {
    window.tosho
      .setStar({ id: songId, kind: 'song', starred })
      .then(() =>
        setResults((current) => ({
          ...current,
          songs: current.songs.map((song) => (song.id === songId ? { ...song, starred } : song))
        }))
      )
      .catch(() => undefined)
  }

  const hasQuery = query.trim().length > 0
  const total = results.songs.length + results.albums.length + results.artists.length

  return (
    <section className="page" aria-labelledby="search-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">Library</p>
          <h1 id="search-title">Search</h1>
          <p className="page-subtitle">Find songs, artists and albums in your library.</p>
        </div>
      </header>

      <div className="search-bar" role="search">
        <Icon name="search" size={19} />
        <input
          ref={inputRef}
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search songs, artists or albums…"
          aria-label="Search songs, artists or albums"
          spellCheck={false}
          autoComplete="off"
        />
        {hasQuery && (
          <button
            type="button"
            className="icon-btn search-clear"
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
            title="Clear search"
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </div>

      {!hasQuery ? (
        <p className="empty-note">Type a song, artist or album name to start.</p>
      ) : loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Searching…</span>
        </div>
      ) : error ? (
        <div className="form-error" role="alert">
          <Icon name="alert" size={17} />
          <span>{error}</span>
        </div>
      ) : total === 0 ? (
        <p className="empty-note">No matches for “{query.trim()}”. Try another name.</p>
      ) : (
        <>
          {results.artists.length > 0 && (
            <section className="search-section" aria-labelledby="search-artists">
              <div className="search-section-head">
                <h2 id="search-artists">Artists</h2>
                <span>{formatCount(results.artists.length, 'artist')}</span>
              </div>
              <div className="artist-grid">
                {results.artists.map((artist) => (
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

          {results.albums.length > 0 && (
            <section className="search-section" aria-labelledby="search-albums">
              <div className="search-section-head">
                <h2 id="search-albums">Albums</h2>
                <span>{formatCount(results.albums.length, 'album')}</span>
              </div>
              <div className="album-grid">
                {results.albums.map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            </section>
          )}

          {results.songs.length > 0 && (
            <section className="search-section" aria-labelledby="search-songs">
              <div className="search-section-head">
                <h2 id="search-songs">Songs</h2>
                <span>{formatCount(results.songs.length, 'song')}</span>
                <button type="button" className="btn-primary btn-small" onClick={() => onPlay(sortedSongs, 0)}>
                  <Icon name="play" size={15} />
                  <span>Play all</span>
                </button>
              </div>
              <SongSortBar sort={sort} onChange={setSort} />
              <div className="track-list">
                {sortedSongs.map((song, index) => (
                  <TrackRow
                    key={song.id}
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
            </section>
          )}
        </>
      )}
    </section>
  )
}
