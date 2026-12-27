import { useEffect, useMemo, useRef, useState } from 'react'
import type { LocalPlaylist, Song } from '../../../shared/types'
import { AsciiCauldron } from '../components/AsciiCauldron'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Cover } from '../components/Cover'
import { Icon } from '../components/Icon'
import { InstallButton } from '../components/InstallButton'
import { SongSortBar } from '../components/SongSortBar'
import { StatePanel } from '../components/StatePanel'
import { TrackRow } from '../components/TrackRow'
import { WitchCauldron } from '../components/WitchCauldron'
import { formatCount, formatTotalDuration, playlistCoverUrl } from '../format'
import { evaluateSmartPlaylist } from '../smart'
import { onStarChanged } from '../starEvents'
import { DEFAULT_SONG_SORT, sortSongs } from '../sort'
import type { SongSortState } from '../sort'
import { useStats } from '../stats'
import type { StartOptions } from '../usePlayer'

interface PlaylistDetailViewProps {
  playlistId: string
  local: boolean
  localPlaylists: LocalPlaylist[]
  serverCover?: string | null
  onBack: () => void
  onPlay: (songs: Song[], startIndex: number, options?: StartOptions) => void
  onEnqueue: (songs: Song[], playNext?: boolean) => void
  onDeleted: () => void
  onPlaylistsChanged: () => void | Promise<void>
  onEditSmart: (playlistId: string) => void
  currentSongId: string | null
  isPlaying: boolean
  enableRandomMix: boolean
  cauldronEnabled?: boolean
  celebrationAt?: number | null
  genreVersion?: number
}

export function PlaylistDetailView({
  playlistId,
  local,
  localPlaylists,
  serverCover = null,
  onBack,
  onPlay,
  onEnqueue,
  onDeleted,
  onPlaylistsChanged,
  onEditSmart,
  currentSongId,
  isPlaying,
  enableRandomMix,
  cauldronEnabled = true,
  celebrationAt = null,
  genreVersion = 0
}: PlaylistDetailViewProps) {
  const [songs, setSongs] = useState<Song[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const [smart, setSmart] = useState(false)
  const [ruleCount, setRuleCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [coverBusy, setCoverBusy] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<{ index: number; after: boolean } | null>(null)
  const [reordering, setReordering] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [nameBusy, setNameBusy] = useState(false)
  const [isPublic, setIsPublic] = useState(false)
  const [publicBusy, setPublicBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dunking, setDunking] = useState(false)
  const lastCelebration = useRef<number | null>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const stats = useStats()
  const [sort, setSort] = useState<SongSortState>(DEFAULT_SONG_SORT)
  const [query, setQuery] = useState('')
  const sortedSongs = useMemo(() => sortSongs(songs, sort, stats), [songs, sort, stats])
  const filteredSongs = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return sortedSongs
    return sortedSongs.filter((song) =>
      [song.title, song.artist, song.album, song.genre].some((value) => (value ?? '').toLowerCase().includes(needle))
    )
  }, [sortedSongs, query])
  const filteredKeys = useMemo(() => {
    const seen = new Map<string, number>()
    return filteredSongs.map((song) => {
      const count = (seen.get(song.id) ?? 0) + 1
      seen.set(song.id, count)
      return `${song.id}#${count}`
    })
  }, [filteredSongs])

  useEffect(() => {
    setQuery('')
  }, [playlistId, local])

  useEffect(() => {
    if (!celebrationAt || !cauldronEnabled) return
    if (lastCelebration.current === celebrationAt) return
    lastCelebration.current = celebrationAt
    setDunking(true)
    const timer = window.setTimeout(() => setDunking(false), 3000)
    return () => window.clearTimeout(timer)
  }, [celebrationAt, cauldronEnabled])

  const localPlaylist = local ? localPlaylists.find((item) => item.id === playlistId) : undefined
  const localUpdatedAt = localPlaylist?.updatedAt

  useEffect(() => {
    if (!editingName) return
    nameInputRef.current?.focus()
    nameInputRef.current?.select()
  }, [editingName])

  const loadedKeyRef = useRef<string | null>(null)

  const pageRef = useRef<HTMLElement>(null)
  const [topbarHidden, setTopbarHidden] = useState(false)
  const [scrolledDown, setScrolledDown] = useState(false)
  const scrollStateRef = useRef({ last: 0, hidden: false, scrolled: false })

  useEffect(() => {
    const page = pageRef.current
    const scroller = page?.closest('.content') as HTMLElement | null
    if (!scroller) return
    scrollStateRef.current = { last: scroller.scrollTop, hidden: false, scrolled: scroller.scrollTop > 8 }
    setTopbarHidden(false)
    setScrolledDown(scroller.scrollTop > 8)
    let frame = 0
    const update = (): void => {
      frame = 0
      const top = scroller.scrollTop
      const state = scrollStateRef.current
      const delta = top - state.last
      if (Math.abs(delta) < 2) return
      state.last = top
      const scrolled = top > 8
      if (scrolled !== state.scrolled) {
        state.scrolled = scrolled
        setScrolledDown(scrolled)
      }
      let hidden = state.hidden
      if (top <= 24) hidden = false
      else if (delta > 4 && top > 120) hidden = true
      else if (delta < -4) hidden = false
      if (hidden !== state.hidden) {
        state.hidden = hidden
        setTopbarHidden(hidden)
      }
    }
    const onScroll = (): void => {
      if (frame === 0) frame = window.requestAnimationFrame(update)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [playlistId, local])

  useEffect(() => {
    let cancelled = false
    const key = `${local ? 'local' : 'server'}:${playlistId}`
    const switched = loadedKeyRef.current !== key
    if (switched) {
      setLoading(true)
      setError(null)
      setActionError(null)
      setEditingName(false)
    }

    if (local) {
      const playlist = localPlaylists.find((item) => item.id === playlistId)
      if (!playlist) {
        setError('This playlist was not found.')
        setLoading(false)
        loadedKeyRef.current = key
        return
      }

      setName(playlist.name)
      setDescription(playlist.description)
      setSource(playlist.source)
      setSmart(playlist.kind === 'smart')
      setRuleCount(playlist.rules.length)
      setIsPublic(false)

      if (playlist.kind === 'static') {
        setSongs(playlist.songs)
        setLoading(false)
        loadedKeyRef.current = key
        return
      }

      Promise.all([window.tosho.getLibrarySongs(), window.tosho.getStats()])
        .then(([library, stats]) => {
          if (cancelled) return
          setSongs(evaluateSmartPlaylist(playlist, library, stats))
          loadedKeyRef.current = key
        })
        .catch((reason: unknown) => {
          if (!cancelled) {
            setError(reason instanceof Error ? reason.message : 'Could not build this smart playlist.')
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })

      return () => {
        cancelled = true
      }
    }

    window.tosho
      .getPlaylist(playlistId)
      .then((detail) => {
        if (cancelled) return
        loadedKeyRef.current = key
        setName(detail.playlist.name)
        setDescription(detail.playlist.comment)
        setSource('Navidrome')
        setSmart(false)
        setRuleCount(0)
        setIsPublic(Boolean(detail.playlist.public))
        setSongs(detail.songs)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load this playlist.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [playlistId, local, localPlaylists, localUpdatedAt, reloadKey, genreVersion])

  useEffect(() => {
    return onStarChanged((songId, starredNow) => {
      setSongs((list) => list.map((song) => (song.id === songId ? { ...song, starred: starredNow } : song)))
    })
  }, [])

  async function handleChooseCover(): Promise<void> {
    if (coverBusy) return
    setCoverBusy(true)
    setActionError(null)
    try {
      const updated = local
        ? await window.tosho.choosePlaylistCover(playlistId)
        : await window.tosho.chooseServerPlaylistCover(playlistId)
      if (updated) await onPlaylistsChanged()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not save this picture.')
    } finally {
      setCoverBusy(false)
    }
  }

  async function handleRemoveCover(): Promise<void> {
    if (coverBusy) return
    setCoverBusy(true)
    setActionError(null)
    try {
      if (local) await window.tosho.clearPlaylistCover(playlistId)
      else await window.tosho.clearServerPlaylistCover(playlistId)
      await onPlaylistsChanged()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not remove this picture.')
    } finally {
      setCoverBusy(false)
    }
  }

  function startEditName(): void {
    setNameDraft(name)
    setActionError(null)
    setEditingName(true)
  }

  function cancelEditName(): void {
    if (nameBusy) return
    setEditingName(false)
    setActionError(null)
  }

  async function saveName(): Promise<void> {
    if (nameBusy) return
    const next = nameDraft.trim()
    if (!next) {
      setActionError('Give the playlist a name.')
      return
    }
    if (next === name) {
      setEditingName(false)
      return
    }
    setNameBusy(true)
    setActionError(null)
    try {
      if (local) {
        const playlist = localPlaylists.find((item) => item.id === playlistId)
        if (!playlist) throw new Error('This playlist was not found.')
        await window.tosho.saveLocalPlaylist({
          id: playlist.id,
          name: next,
          description: playlist.description,
          kind: playlist.kind,
          songs: playlist.songs,
          rules: playlist.rules,
          match: playlist.match,
          source: playlist.source
        })
      } else {
        await window.tosho.renameServerPlaylist(playlistId, next)
      }
      setName(next)
      setEditingName(false)
      await onPlaylistsChanged()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not rename this playlist.')
    } finally {
      setNameBusy(false)
    }
  }

  async function togglePublic(): Promise<void> {
    if (publicBusy || local) return
    setPublicBusy(true)
    setActionError(null)
    try {
      const next = !isPublic
      await window.tosho.setServerPlaylistPublic(playlistId, next)
      setIsPublic(next)
      await onPlaylistsChanged()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not change who can see this playlist.')
    } finally {
      setPublicBusy(false)
    }
  }

  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const canReorderSongs = local ? !smart : true
  const orderEditable = canReorderSongs && sort.key === 'default' && !query.trim() && songs.length > 1
  const reorderable = orderEditable && !reordering

  async function saveSongOrder(next: Song[]): Promise<void> {
    if (reordering) return
    setReordering(true)
    setActionError(null)
    try {
      if (local) {
        const playlist = localPlaylists.find((item) => item.id === playlistId)
        if (!playlist) throw new Error('This playlist was not found.')
        await window.tosho.saveLocalPlaylist({
          id: playlist.id,
          name: playlist.name,
          description: playlist.description,
          kind: 'static',
          songs: next,
          rules: playlist.rules,
          match: playlist.match,
          source: playlist.source
        })
      } else {
        await window.tosho.reorderServerPlaylist(
          playlistId,
          next.map((song) => song.id)
        )
      }
      setSongs(next)
      await onPlaylistsChanged()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not change the song order.')
    } finally {
      setReordering(false)
    }
  }

  function moveSong(index: number, delta: -1 | 1): void {
    if (!reorderable) return
    const target = index + delta
    if (target < 0 || target >= songs.length) return
    const next = [...songs]
    const [moved] = next.splice(index, 1)
    if (!moved) return
    next.splice(target, 0, moved)
    void saveSongOrder(next)
  }

  function handleSongDragStart(event: React.DragEvent<HTMLDivElement>, index: number): void {
    if (!reorderable) {
      event.preventDefault()
      return
    }
    setDragIndex(index)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }

  function handleSongDragOver(event: React.DragEvent<HTMLDivElement>, index: number): void {
    if (dragIndex === null || dragIndex === index) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > rect.top + rect.height / 2
    setDropAt((current) =>
      current && current.index === index && current.after === after ? current : { index, after }
    )
  }

  function endSongDrag(): void {
    setDragIndex(null)
    setDropAt(null)
  }

  function handleSongDrop(event: React.DragEvent<HTMLDivElement>, index: number): void {
    event.preventDefault()
    const from = dragIndex
    const drop = dropAt
    endSongDrag()
    if (from === null || !drop || from === drop.index || drop.index !== index) return
    const next = [...songs]
    const [moved] = next.splice(from, 1)
    if (!moved) return
    let insertAt = drop.index
    if (from < drop.index) insertAt -= 1
    if (drop.after) insertAt += 1
    insertAt = Math.max(0, Math.min(next.length, insertAt))
    if (insertAt === from) return
    next.splice(insertAt, 0, moved)
    void saveSongOrder(next)
  }

  function handleBack(): void {
    if (!isPhoneApp) {
      const scroller = pageRef.current?.closest('.content') as HTMLElement | null
      if (scroller && scroller.scrollTop > 8) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        scroller.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
        return
      }
    }
    onBack()
  }

  async function handleDelete(): Promise<void> {
    if (deleting) return
    setDeleting(true)
    setActionError(null)
    try {
      if (local) await window.tosho.deleteLocalPlaylist(playlistId)
      else await window.tosho.deleteServerPlaylist(playlistId)
      setConfirmDelete(false)
      onDeleted()
      setDeleting(false)
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not delete this playlist.')
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  const totalDuration = songs.reduce((sum, song) => sum + (song.duration || 0), 0)
  const summary = [
    formatCount(songs.length, 'track'),
    formatTotalDuration(totalDuration),
    smart ? `${formatCount(ruleCount, 'rule')} · Smart playlist` : null
  ]
    .filter(Boolean)
    .join(' · ')
  const coverId = songs.find((song) => song.coverArt)?.coverArt ?? null
  const customCover = local
    ? localPlaylist?.coverArt
      ? playlistCoverUrl(localPlaylist.coverArt)
      : null
    : serverCover
      ? playlistCoverUrl(serverCover)
      : null

  return (
    <section className={`page detail-page playlist-detail${dunking ? ' is-dunking' : ''}`} aria-label="Playlist" ref={pageRef}>
      {dunking && (
        <div className="pot-dunk" role="status" aria-live="polite">
          <div className="pot-dunk-pot" aria-hidden="true">
            <WitchCauldron className="pot-dunk-cauldron" />
            <span className="pot-splash pot-splash-one" />
            <span className="pot-splash pot-splash-two" />
            <span className="pot-splash pot-splash-three" />
          </div>
          <div className="pot-dunk-card">
            <p className="eyebrow">Smart playlist saved</p>
            <strong>{name || 'Untitled playlist'}</strong>
            <span>{formatCount(songs.length, 'track')} stirred into the brew</span>
          </div>
        </div>
      )}
      <div className={`detail-topbar${topbarHidden ? ' is-hidden' : ''}`}>
        <button type="button" className="back-btn" onClick={handleBack}>
          <Icon name="back" size={17} />
          <span>{scrolledDown && !isPhoneApp ? 'Back to top' : 'Back'}</span>
        </button>
        {!loading && !error && (
          <button
            type="button"
            className="btn-ghost detail-delete-btn"
            onClick={() => setConfirmDelete(true)}
            disabled={deleting}
          >
            <Icon name="trash" size={17} />
            <span>{deleting ? 'Deleting…' : 'Delete'}</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="album-hero" aria-hidden="true">
          <div className="skeleton skeleton-hero-cover" />
          <div className="album-hero-info">
            <div className="skeleton skeleton-line skeleton-line-tiny" />
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line skeleton-line-mid" />
          </div>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not open this playlist"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : (
        <>
          <header className="album-hero">
            <Cover
              id={customCover ? null : coverId}
              src={customCover}
              className="album-hero-cover"
              size={700}
              alt={`${name} cover`}
            />
            <div className="album-hero-info">
              <p className="eyebrow">
                Playlist{smart ? ' · Smart' : ''}
                {source ? ` · ${source}` : ''}
                {!local && isPublic ? ' · Public' : ''}
              </p>
              {editingName ? (
                <form
                  className="playlist-title-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveName()
                  }}
                >
                  <input
                    ref={nameInputRef}
                    className="playlist-title-input"
                    type="text"
                    value={nameDraft}
                    maxLength={80}
                    disabled={nameBusy}
                    aria-label="Playlist name"
                    onChange={(event) => setNameDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        cancelEditName()
                      }
                    }}
                  />
                  <button type="submit" className="btn-primary btn-small" disabled={nameBusy || !nameDraft.trim()}>
                    {nameBusy ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" className="btn-ghost btn-small" onClick={cancelEditName} disabled={nameBusy}>
                    Cancel
                  </button>
                </form>
              ) : (
                <h1>
                  <button
                    type="button"
                    className="playlist-title-btn"
                    onClick={startEditName}
                    disabled={deleting}
                    title="Click to change the playlist name"
                    aria-label={`Rename ${name || 'this playlist'}`}
                  >
                    <span>{name}</span>
                    <Icon name="edit" size={17} />
                  </button>
                </h1>
              )}
              {description && <p className="detail-credit">{description}</p>}
              <p className="detail-meta">{summary}</p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onPlay(sortedSongs, 0)}
                  disabled={songs.length === 0}
                >
                  <Icon name="play" size={18} />
                  <span>Play</span>
                </button>
                {enableRandomMix && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => onPlay(sortedSongs, -1, { shuffle: true, randomStart: true })}
                    disabled={songs.length === 0}
                    title="Start at a random track and shuffle the rest"
                  >
                    <Icon name="shuffle" size={17} />
                    <span>Random mix</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => onEnqueue(sortedSongs, false)}
                  disabled={songs.length === 0}
                >
                  <Icon name="queue" size={17} />
                  <span>Add to queue</span>
                </button>
                <InstallButton songs={sortedSongs} />
                {!local && (
                  <button
                    type="button"
                    className={`btn-ghost${isPublic ? ' is-on' : ''}`}
                    onClick={() => void togglePublic()}
                    disabled={publicBusy || deleting}
                    aria-pressed={isPublic}
                    title={
                      isPublic
                        ? 'Make this playlist private again. Only you can see it.'
                        : 'Let every Navidrome user see this playlist.'
                    }
                  >
                    <Icon name={isPublic ? 'check' : 'sparkles'} size={17} />
                    <span>{publicBusy ? 'Saving…' : isPublic ? 'Make private' : 'Make public'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handleChooseCover()}
                  disabled={coverBusy || deleting}
                  title={customCover ? 'Choose another picture for this playlist' : 'Choose a picture for this playlist'}
                >
                  <Icon name="edit" size={17} />
                  <span>{coverBusy ? 'Saving…' : customCover ? 'Change picture' : 'Set picture'}</span>
                </button>
                {customCover && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => void handleRemoveCover()}
                    disabled={coverBusy || deleting}
                    title="Remove the custom picture"
                  >
                    <Icon name="trash" size={17} />
                    <span>Remove picture</span>
                  </button>
                )}
                {local && smart && (
                  <button type="button" className="btn-ghost" onClick={() => onEditSmart(playlistId)}>
                    <Icon name="edit" size={17} />
                    <span>Edit rules</span>
                  </button>
                )}
              </div>
            </div>
          </header>

          {actionError && (
            <div className="form-error" role="alert">
              <Icon name="alert" size={17} />
              <span>{actionError}</span>
            </div>
          )}

          {songs.length === 0 ? (
            <StatePanel
              title={smart ? 'No tracks match yet' : 'This playlist is empty'}
              message={
                smart
                  ? 'Change the rules of this smart playlist to include more tracks from your library.'
                  : 'Import a playlist or add tracks to it on your Navidrome server. It will show up here.'
              }
            />
          ) : (
            <>
              {local && smart && cauldronEnabled && <AsciiCauldron songs={songs} />}
              <div className="playlist-toolbar">
                <SongSortBar sort={sort} onChange={setSort} />
                <div className="search-bar playlist-search" role="search">
                  <Icon name="search" size={16} />
                  <input
                    type="search"
                    className="search-input"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search in playlist…"
                    aria-label="Search in this playlist"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  {query && (
                    <button
                      type="button"
                      className="icon-btn search-clear"
                      onClick={() => setQuery('')}
                      aria-label="Clear playlist search"
                      title="Clear search"
                    >
                      <Icon name="close" size={15} />
                    </button>
                  )}
                </div>
              </div>
              {query.trim() && (
                <p className="playlist-search-count" role="status" aria-live="polite">
                  {filteredSongs.length} of {songs.length} {songs.length === 1 ? 'song' : 'songs'} match your search.
                </p>
              )}
              {canReorderSongs && songs.length > 1 && (
                <p className="playlist-reorder-hint">
                  {sort.key !== 'default'
                    ? 'Set Sort by to Default to change the playlist order.'
                    : query.trim()
                      ? 'Clear the search to change the playlist order.'
                      : reordering
                        ? 'Saving the new order…'
                        : 'Drag a song, or use the arrow buttons, to change the order.'}
                </p>
              )}
              {filteredSongs.length === 0 ? (
                <StatePanel
                  title="No songs match your search"
                  message="Try a different word, or clear the search."
                  actionLabel="Clear search"
                  onAction={() => setQuery('')}
                />
              ) : (
              <div className="track-list">
                {filteredSongs.map((song, index) => {
                  const isDragging = dragIndex === index
                  const dropClass =
                    dropAt && dropAt.index === index
                      ? dropAt.after
                        ? ' is-drop-after'
                        : ' is-drop-before'
                      : ''
                  return (
                    <div
                      key={filteredKeys[index] ?? song.id}
                      className={`track-drag-row${reorderable ? ' is-draggable' : ''}${isDragging ? ' is-dragging' : ''}${dropClass}`}
                      draggable={reorderable && !isPhoneApp}
                      onDragStart={(event) => handleSongDragStart(event, index)}
                      onDragOver={(event) => handleSongDragOver(event, index)}
                      onDrop={(event) => handleSongDrop(event, index)}
                      onDragEnd={endSongDrag}
                    >
                      <TrackRow
                        song={song}
                        index={index}
                        isCurrent={currentSongId === song.id}
                        isPlaying={isPlaying}
                        onPlay={() => onPlay(filteredSongs, index)}
                        showAlbum
                        actions={
                          orderEditable ? (
                            <span className="track-move">
                              <button
                                type="button"
                                className="track-move-btn"
                                onClick={() => moveSong(index, -1)}
                                disabled={reordering || index === 0}
                                aria-label={`Move ${song.title} up`}
                                title="Move up"
                              >
                                <Icon name="up" size={15} />
                              </button>
                              <button
                                type="button"
                                className="track-move-btn"
                                onClick={() => moveSong(index, 1)}
                                disabled={reordering || index === filteredSongs.length - 1}
                                aria-label={`Move ${song.title} down`}
                                title="Move down"
                              >
                                <Icon name="down" size={15} />
                              </button>
                            </span>
                          ) : undefined
                        }
                      />
                    </div>
                  )
                })}
              </div>
              )}
            </>
          )}
        </>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete this playlist?"
          message={
            local
              ? `Delete "${name || 'this playlist'}" from ${document.documentElement.classList.contains('is-ios') ? 'this iPhone' : 'this computer'}? This cannot be undone.`
              : `Delete "${name || 'this playlist'}" on your Navidrome server? This cannot be undone.`
          }
          confirmLabel="Delete playlist"
          busy={deleting}
          busyLabel="Deleting…"
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </section>
  )
}
