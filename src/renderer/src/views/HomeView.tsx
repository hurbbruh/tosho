import { useEffect, useMemo, useState } from 'react'
import type { Album, Genre, PlayStats, Song } from '../../../shared/types'
import { AlbumCard } from '../components/AlbumCard'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { TrackRow } from '../components/TrackRow'
import { VinylCauldron } from '../components/VinylCauldron'
import { formatCount } from '../format'
import { onStarChanged } from '../starEvents'
import type { StartOptions } from '../usePlayer'

type PlayRequest = (songs: Song[], startIndex: number, options?: StartOptions) => void

interface HomeViewProps {
  onOpenAlbum: (id: string) => void
  onOpenArtist: (id: string) => void
  onOpenGenre: (name: string) => void
  onOpenTracks: () => void
  onPlay: PlayRequest
  onToggle: () => void
  currentSongId: string | null
  isPlaying: boolean
  showHat: boolean
  mascotPattern?: string
  genreVersion?: number
}

interface HomeData {
  newest: Album[]
  recent: Album[]
  frequent: Album[]
  genres: Genre[]
  library: Song[]
  stats: PlayStats
}

function greetingForHour(hour: number): string {
  if (hour < 5) return 'Late night listening'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function HomeView({
  onOpenAlbum,
  onOpenArtist,
  onOpenGenre,
  onOpenTracks,
  onPlay,
  onToggle,
  currentSongId,
  isPlaying,
  showHat,
  genreVersion = 0
}: HomeViewProps) {
  const [data, setData] = useState<HomeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      window.tosho.getAlbums('newest'),
      window.tosho.getAlbums('recent'),
      window.tosho.getAlbums('frequent'),
      window.tosho.getGenres(),
      window.tosho.getLibrarySongs(),
      window.tosho.getStats()
    ])
      .then(([newest, recent, frequent, genres, library, stats]) => {
        if (!cancelled) setData({ newest, recent, frequent, genres, library, stats })
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load your home page.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey, genreVersion])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setData((current) =>
        current
          ? {
              ...current,
              library: current.library.map((song) =>
                song.id === songId ? { ...song, starred: starredNow } : song
              )
            }
          : current
      )
    })
  }, [])

  const cauldronAlbums = useMemo<Album[]>(() => {
    if (!data) return []
    const seen = new Set<string>()
    const mix: Album[] = []
    for (const album of [...data.frequent, ...data.recent, ...data.newest]) {
      if (!album.id || seen.has(album.id)) continue
      seen.add(album.id)
      mix.push(album)
      if (mix.length >= 14) break
    }
    const named = mix.filter((album) => album.coverArt && !album.name.trim().startsWith('['))
    return (named.length >= 4 ? named : mix).slice(0, 7)
  }, [data])

  const picks = useMemo(() => {
    if (!data) return { recommended: [], reason: '', topArtist: '', moreFromArtist: [] as Song[] }
    const { library, stats } = data
    const byId = new Map(library.map((song) => [song.id, song]))

    const scored = Object.entries(stats)
      .filter(([, stat]) => stat.plays > 0)
      .sort((a, b) => b[1].score - a[1].score)
      .map(([id]) => byId.get(id))
      .filter((song): song is Song => Boolean(song))

    const recommended: Song[] = [...scored.slice(0, 10)]
    if (recommended.length < 8) {
      const known = new Set(recommended.map((song) => song.id))
      const fillers = shuffle(library.filter((song) => !known.has(song.id))).slice(0, 10 - recommended.length)
      recommended.push(...fillers)
    }
    const personalised = scored.length > 0
    const reason = personalised
      ? 'From the tracks you play and finish on this computer.'
      : 'Fresh picks while tosho learns what you like.'

    const artistScores = new Map<string, number>()
    for (const [id, stat] of Object.entries(stats)) {
      const song = byId.get(id)
      if (!song || stat.plays === 0) continue
      artistScores.set(song.artist, (artistScores.get(song.artist) ?? 0) + stat.score + stat.plays)
    }
    let topArtist = ''
    let topScore = 0
    for (const [artist, score] of artistScores) {
      if (score > topScore) {
        topArtist = artist
        topScore = score
      }
    }
    const moreFromArtist = topArtist
      ? library.filter((song) => song.artist === topArtist).slice(0, 8)
      : []

    return { recommended, reason, topArtist, moreFromArtist }
  }, [data])

  const lovedAlbums = useMemo<Album[]>(() => {
    if (!data) return []
    const groups = new Map<string, { album: Album; score: number }>()
    for (const song of data.library) {
      const plays = data.stats[song.id]?.plays ?? 0
      if (!song.albumId || (!song.starred && plays === 0)) continue
      const score = (song.starred ? 12 : 0) + plays
      const existing = groups.get(song.albumId)
      if (existing) {
        existing.score += score
        existing.album.songCount += 1
        existing.album.duration += song.duration
        existing.album.starred = Boolean(existing.album.starred || song.starred)
      } else {
        groups.set(song.albumId, {
          score,
          album: {
            id: song.albumId,
            name: song.album,
            artist: song.artist,
            artistId: song.artistId,
            coverArt: song.coverArt,
            songCount: 1,
            duration: song.duration,
            year: song.year,
            genre: song.genre ?? null,
            starred: Boolean(song.starred)
          }
        })
      }
    }
    return [...groups.values()]
      .filter((group) => !group.album.name.trim().startsWith('['))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((group) => group.album)
  }, [data])

  const pickNotes = useMemo<Record<string, string>>(() => {
    if (!data) return {}
    const frequent = new Set(data.frequent.map((album) => album.id))
    const recent = new Set(data.recent.map((album) => album.id))
    const newest = new Set(data.newest.map((album) => album.id))
    const notes: Record<string, string> = {}
    for (const album of cauldronAlbums) {
      if (picks.topArtist && album.artist === picks.topArtist) {
        notes[album.id] = `You listen to ${album.artist} more than any other artist.`
      } else if (frequent.has(album.id)) {
        notes[album.id] = 'You play this album a lot.'
      } else if (recent.has(album.id)) {
        notes[album.id] = 'This album came up in your recent listening.'
      } else if (newest.has(album.id)) {
        notes[album.id] = 'A new arrival in your library.'
      } else {
        notes[album.id] = 'Picked by the brew from your library.'
      }
    }
    return notes
  }, [data, cauldronAlbums, picks.topArtist])

  return (
    <section className="page" aria-labelledby="home-title">
      <header className="home-hero">
        <div className="home-hero-main">
          <h1 id="home-title">{greetingForHour(new Date().getHours())}</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading your library…'
              : error
                ? 'Your home page could not be loaded.'
                : 'Recommendations, genres and recent listening in one place.'}
          </p>
          {!loading && !error && picks.recommended.length > 0 && (
            <button type="button" className="btn-primary home-play" onClick={() => onPlay(picks.recommended, 0)}>
              <Icon name="play" size={18} />
              <span>Play recommendations</span>
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Building your home page…</span>
        </div>
      ) : error || !data ? (
        <StatePanel
          tone="error"
          title="Could not load Home"
          message={error ?? 'Try again in a moment.'}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : (
        <>
          {showHat && (
            <VinylCauldron
              albums={cauldronAlbums}
              currentSongId={currentSongId}
              isPlaying={isPlaying}
              onOpenAlbum={onOpenAlbum}
              onPlay={onPlay}
              onToggle={onToggle}
              showHat={showHat}
              pickNotes={pickNotes}
            />
          )}

          {lovedAlbums.length > 0 && (
            <section className="home-section" aria-labelledby="home-loved">
              <div className="section-head">
                <div>
                  <h2 id="home-loved">Your most loved</h2>
                  <p className="section-sub">Albums with your starred songs and the songs you play most.</p>
                </div>
              </div>
              <div className="album-grid">
                {lovedAlbums.map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            </section>
          )}

          <section className="home-section" aria-labelledby="home-recommended">
            <div className="section-head">
              <div>
                <h2 id="home-recommended">Recommended for you</h2>
                <p className="section-sub">{picks.reason}</p>
              </div>
              {picks.recommended.length > 0 && (
                <div className="section-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onPlay(picks.recommended, Math.floor(Math.random() * picks.recommended.length), { shuffle: true, randomStart: true })}
                  >
                    <Icon name="shuffle" size={16} />
                    <span>Random mix</span>
                  </button>
                </div>
              )}
            </div>
            {picks.recommended.length === 0 ? (
              <p className="empty-note">Play a few tracks and recommendations will appear here.</p>
            ) : (
              <div className="track-list">
                {picks.recommended.map((song, index) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    index={index}
                    isCurrent={currentSongId === song.id}
                    isPlaying={isPlaying}
                    onPlay={() => onPlay(picks.recommended, index)}
                    showAlbum
                  />
                ))}
              </div>
            )}
          </section>

          {picks.topArtist && picks.moreFromArtist.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <div>
                  <h2>More from {picks.topArtist}</h2>
                  <p className="section-sub">Based on the artist you listen to most.</p>
                </div>
                <div className="section-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    onClick={() => onPlay(picks.moreFromArtist, 0, { shuffle: true })}
                  >
                    <Icon name="shuffle" size={16} />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>
              <div className="track-list">
                {picks.moreFromArtist.map((song, index) => (
                  <TrackRow
                    key={song.id}
                    song={song}
                    index={index}
                    isCurrent={currentSongId === song.id}
                    isPlaying={isPlaying}
                    onPlay={() => onPlay(picks.moreFromArtist, index)}
                    showAlbum
                  />
                ))}
              </div>
            </section>
          )}

          {data.genres.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <div>
                  <h2>Genres</h2>
                  <p className="section-sub">{formatCount(data.genres.length, 'genre')} in your library.</p>
                </div>
              </div>
              <div className="chip-row">
                {data.genres.slice(0, 14).map((genre) => (
                  <button
                    key={genre.name}
                    type="button"
                    className="genre-chip"
                    onClick={() => onOpenGenre(genre.name)}
                  >
                    <span>{genre.name}</span>
                    <small>{genre.songCount}</small>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="home-section" aria-labelledby="home-recently-added">
            <div className="section-head">
              <div>
                <h2 id="home-recently-added">Recently added</h2>
                <p className="section-sub">New albums in your library.</p>
              </div>
            </div>
            {data.newest.length === 0 ? (
              <p className="empty-note">Navidrome has no recently added albums yet.</p>
            ) : (
              <div className="album-grid">
                {data.newest.slice(0, 8).map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            )}
          </section>

          <section className="home-section">
            <div className="section-head">
              <div>
                <h2>Jump back in</h2>
                <p className="section-sub">Albums you played recently.</p>
              </div>
            </div>
            {data.recent.length === 0 ? (
              <p className="empty-note">Navidrome has no recently played albums yet.</p>
            ) : (
              <div className="album-grid">
                {data.recent.slice(0, 8).map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            )}
          </section>

          {data.frequent.length > 0 && (
            <section className="home-section">
              <div className="section-head">
                <div>
                  <h2>Played most</h2>
                  <p className="section-sub">Your most played albums on Navidrome.</p>
                </div>
              </div>
              <div className="album-grid">
                {data.frequent.slice(0, 8).map((album) => (
                  <AlbumCard key={album.id} album={album} onOpen={onOpenAlbum} />
                ))}
              </div>
            </section>
          )}

          <section className="home-section">
            <div className="section-head">
              <div>
                <h2>Your whole library</h2>
                <p className="section-sub">Artists, genres, folders and every track.</p>
              </div>
            </div>
            <div className="quick-links">
              <button type="button" className="quick-link" onClick={onOpenTracks}>
                <Icon name="tracks" size={20} />
                <span>Tracks</span>
              </button>
              <button type="button" className="quick-link" onClick={() => onOpenArtist('')} disabled hidden>
                <span>Artists</span>
              </button>
            </div>
          </section>
        </>
      )}
    </section>
  )
}
