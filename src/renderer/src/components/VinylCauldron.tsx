import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { Album, AlbumDetail, Song } from '../../../shared/types'
import type { StartOptions } from '../usePlayer'
import { formatTime } from '../format'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { WitchCauldron } from './WitchCauldron'

interface VinylCauldronProps {
  albums: Album[]
  currentSongId: string | null
  isPlaying: boolean
  onOpenAlbum: (id: string) => void
  onPlay: (songs: Song[], startIndex: number, options?: StartOptions) => void
  onToggle: () => void
  showHat: boolean
  pickNotes?: Record<string, string>
}

export function VinylCauldron({
  albums,
  currentSongId,
  isPlaying,
  onOpenAlbum,
  onPlay,
  onToggle,
  showHat,
  pickNotes
}: VinylCauldronProps) {
  const list = useMemo(() => albums.slice(0, 7), [albums])
  const [selectedId, setSelectedId] = useState<string | null>(list[Math.floor((list.length - 1) / 2)]?.id ?? null)
  const [mode, setMode] = useState<'records' | 'list'>('records')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<AlbumDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [playing, setPlaying] = useState<{ albumId: string; songIds: Set<string> } | null>(null)
  const aliveRef = useRef(true)
  const fanRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    if (list.length === 0) {
      setSelectedId(null)
      return
    }
    if (!list.some((album) => album.id === selectedId)) setSelectedId(list[Math.floor((list.length - 1) / 2)].id)
  }, [list, selectedId])

  const selected = list.find((album) => album.id === selectedId) ?? list[0] ?? null
  const selectedIndex = selected ? list.findIndex((album) => album.id === selected.id) : -1

  useEffect(() => {
    if (!selected) {
      setDetail(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetail(null)
    window.tosho
      .getAlbum(selected.id)
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .catch(() => {
        if (!cancelled) setDetail(null)
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selected?.id])

  const albumIsCurrent = Boolean(playing && selected && playing.albumId === selected.id && currentSongId && playing.songIds.has(currentSongId))
  const isSpinning = Boolean(albumIsCurrent && isPlaying)

  async function playAlbum(album: Album, startIndex = 0): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const result = detail && detail.album.id === album.id ? detail : await window.tosho.getAlbum(album.id)
      if (result.songs.length === 0) throw new Error('This album has no tracks on the server.')
      setPlaying({ albumId: album.id, songIds: new Set(result.songs.map((song) => song.id)) })
      onPlay(result.songs, Math.min(Math.max(startIndex, 0), result.songs.length - 1))
    } catch (reason) {
      if (aliveRef.current) setError(reason instanceof Error ? reason.message : 'Could not play this album.')
    } finally {
      if (aliveRef.current) setBusy(false)
    }
  }

  function stir(): void {
    if (busy || list.length < 2) return
    const choices = list.filter((album) => album.id !== selected?.id)
    const next = choices[Math.floor(Math.random() * choices.length)] ?? selected
    if (!next || next.id === selected?.id) return
    setSelectedId(next.id)
    void playAlbum(next)
  }

  function handleToggle(): void {
    if (albumIsCurrent) onToggle()
    else if (selected) void playAlbum(selected)
  }

  function handleFanKey(event: KeyboardEvent<HTMLDivElement>): void {
    if (mode !== 'records' || selectedIndex < 0) return
    let target = selectedIndex
    if (event.key === 'ArrowLeft') target -= 1
    else if (event.key === 'ArrowRight') target += 1
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = list.length - 1
    else return
    event.preventDefault()
    target = Math.min(list.length - 1, Math.max(0, target))
    const next = list[target]
    if (!next) return
    setSelectedId(next.id)
    window.requestAnimationFrame(() => {
      fanRef.current?.querySelectorAll<HTMLButtonElement>('.vinyl-record')[target]?.focus()
    })
  }

  function selectAlbum(album: Album): void {
    setSelectedId(album.id)
    setError(null)
  }

  if (!selected || list.length === 0) return null

  const note = pickNotes?.[selected.id] ?? 'A fresh stir from your library.'

  return (
    <section className={`vinyl-hero${showHat ? ' has-hat' : ''}`} aria-labelledby="vinyl-title">
      <div className="vinyl-hero-head">
        <div>
          <h2 id="vinyl-title">Brewing in the cauldron</h2>
          <p className="section-sub">Pick a record to lift it out of the brew. Play it, or open the album.</p>
        </div>
        <div className="vinyl-mode" role="group" aria-label="Cauldron view">
          <button
            type="button"
            className={`tab-btn${mode === 'records' ? ' is-active' : ''}`}
            onClick={() => setMode('records')}
            aria-pressed={mode === 'records'}
          >
            Records
          </button>
          <button
            type="button"
            className={`tab-btn${mode === 'list' ? ' is-active' : ''}`}
            onClick={() => setMode('list')}
            aria-pressed={mode === 'list'}
          >
            List
          </button>
        </div>
      </div>

      {mode === 'records' ? (
        <div className="vinyl-hero-body">
          <div className="vinyl-stage" onKeyDown={handleFanKey}>
            <div
              ref={fanRef}
              className="vinyl-fan"
              role="list"
              aria-label="Albums from the cauldron. Use the left and right arrow keys to pick a record."
            >
              {list.map((album, index) => {
                const slot = index - (list.length - 1) / 2
                const chosen = album.id === selected.id
                const spinning = chosen && isSpinning
                return (
                  <button
                    key={album.id}
                    type="button"
                    role="listitem"
                    className={`vinyl-record${chosen ? ' is-selected' : ''}${spinning ? ' is-playing' : ''}`}
                    style={{ '--vx': slot, '--drop': Math.abs(slot) * Math.abs(slot) * 7 + Math.abs(slot) * 3, '--vr': slot * 2.4, '--vz': Math.round(10 - Math.abs(slot)) } as CSSProperties}
                    onClick={() => selectAlbum(album)}
                    aria-pressed={chosen}
                    aria-label={`${album.name} by ${album.artist}`}
                    title={`${album.name} · ${album.artist}`}
                  >
                    <span className="vinyl-disc">
                      <Cover id={album.coverArt} className="vinyl-cover" alt="" size={300} />
                      <span className="vinyl-ring" />
                      <span className="vinyl-hole" />
                    </span>
                  </button>
                )
              })}
            </div>
            <WitchCauldron className="vinyl-pot" />
            <div className="vinyl-floor" aria-hidden="true" />
          </div>

          <div className="vinyl-info">
            <p className="vinyl-step">
              Record {selectedIndex + 1} of {list.length}
              {isSpinning ? ' · spinning now' : ''}
            </p>
            <h3>{selected.name}</h3>
            <p className="vinyl-meta">
              {[selected.artist, selected.year, `${selected.songCount} ${selected.songCount === 1 ? 'track' : 'tracks'}`]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="vinyl-note">
              <span>Tonight&apos;s pick</span> {note}
            </p>
            <div className="vinyl-actions">
              <button type="button" className="btn-primary" onClick={handleToggle} disabled={busy}>
                <Icon name={isSpinning ? 'pause' : 'play'} size={17} />
                <span>
                  {busy ? 'Lifting the record…' : albumIsCurrent ? (isPlaying ? 'Pause' : 'Resume') : 'Play album'}
                </span>
              </button>
              <button type="button" className="btn-ghost" onClick={stir} disabled={busy || list.length < 2} title="Pick a random record from the brew and play it">
                <Icon name="sparkles" size={16} />
                <span>Stir</span>
              </button>
              <button type="button" className="btn-ghost" onClick={() => onOpenAlbum(selected.id)}>
                Open album
              </button>
            </div>
            {error && (
              <p className="form-error" role="alert">
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </p>
            )}
            <div className="vinyl-queue">
              <p className="vinyl-queue-title">Tracks in this brew</p>
              {detailLoading ? (
                <p className="vinyl-queue-empty">Stirring the track list…</p>
              ) : detail && detail.album.id === selected.id && detail.songs.length > 0 ? (
                <div className="vinyl-tracks" role="list" aria-label={`Tracks on ${selected.name}`}>
                  {detail.songs.map((song, index) => {
                    const current = currentSongId === song.id
                    return (
                      <button
                        key={`${song.id}-${index}`}
                        type="button"
                        role="listitem"
                        className={`vinyl-track${current ? ' is-current' : ''}`}
                        onClick={() => {
                          if (current && albumIsCurrent) onToggle()
                          else void playAlbum(selected, index)
                        }}
                        aria-current={current ? 'true' : undefined}
                      >
                        <span className="vinyl-track-num">{current ? <Icon name={isPlaying ? 'volume' : 'pause'} size={13} /> : index + 1}</span>
                        <span className="vinyl-track-name">{song.title}</span>
                        <span className="vinyl-track-time">{formatTime(song.duration)}</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="vinyl-queue-empty">No track list yet. Open the album to see its songs.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="vinyl-list" role="list" aria-label="Albums from the cauldron">
          {list.map((album) => (
            <div key={album.id} role="listitem">
              <button type="button" className="album-card" onClick={() => onOpenAlbum(album.id)}>
                <span className="album-art-wrap">
                  <Cover id={album.coverArt} className="album-art" alt={`${album.name} cover`} size={300} />
                </span>
                <span className="album-name">{album.name}</span>
                <span className="album-meta">{[album.artist, album.year].filter(Boolean).join(' · ')}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
