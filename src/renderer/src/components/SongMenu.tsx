import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { LocalPlaylist, PlaylistSummary, Song } from '../../../shared/types'
import type { PlayerState } from '../usePlayer'
import { loadInstalled } from '../installed'
import { buildSongRadio } from '../songRadio'
import { emitStarChanged } from '../starEvents'
import { SongCredits } from './SongCredits'

interface OpenMenu {
  song: Song
  x: number
  y: number
}

type SubmenuKey = 'playlist' | 'sleep' | null

export interface SongMenuProviderProps {
  player: PlayerState
  localPlaylists: LocalPlaylist[]
  serverPlaylists: PlaylistSummary[]
  onPlaylistsChanged: () => void | Promise<void>
  onOpenArtist: (id: string) => void
  onOpenAlbum: (id: string) => void
  children: ReactNode
}

export interface SongMenuTriggerEvent {
  clientX: number
  clientY: number
  currentTarget: EventTarget | null
  preventDefault: () => void
}

interface SongMenuContextValue {
  openSongMenu: (event: React.MouseEvent | SongMenuTriggerEvent, song: Song, anchor?: HTMLElement | null) => void
}

const SongMenuContext = createContext<SongMenuContextValue>({ openSongMenu: () => undefined })

export function useSongMenu(): SongMenuContextValue {
  return useContext(SongMenuContext)
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message : 'Something went wrong.'
}

export function SongMenuProvider({
  player,
  localPlaylists,
  serverPlaylists,
  onPlaylistsChanged,
  onOpenArtist,
  onOpenAlbum,
  children
}: SongMenuProviderProps): React.JSX.Element {
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const [left, setLeft] = useState(0)
  const [top, setTop] = useState(0)
  const [busy, setBusy] = useState(false)
  const [submenu, setSubmenu] = useState<SubmenuKey>(null)
  const [newName, setNewName] = useState('')
  const [starred, setStarred] = useState(false)
  const [excluded, setExcluded] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creditsSong, setCreditsSong] = useState<Song | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  const close = useCallback((): void => {
    setMenu(null)
    setSubmenu(null)
    setNewName('')
    setError(null)
    setBusy(false)
  }, [])

  const openSongMenu = useCallback((event: React.MouseEvent | SongMenuTriggerEvent, song: Song, anchor?: HTMLElement | null): void => {
    event.preventDefault()
    const rect = anchor?.getBoundingClientRect()
    const x = rect ? rect.right - 8 : event.clientX
    const y = rect ? rect.bottom + 4 : event.clientY
    triggerRef.current = anchor ?? (event.currentTarget instanceof HTMLElement ? event.currentTarget : null)
    setMenu({ song, x, y })
    setLeft(x)
    setTop(y)
    setBusy(false)
    setSubmenu(null)
    setNewName('')
    setError(null)
    setStarred(Boolean(song.starred))
    setExcluded(false)
  }, [])

  const menuSong = menu?.song ?? null
  const menuSongId = menuSong?.id ?? null

  useEffect(() => {
    if (!menuSongId) return
    let alive = true
    window.tosho
      .getTasteExcluded()
      .then((ids) => {
        if (alive) setExcluded(Array.isArray(ids) && ids.includes(menuSongId))
      })
      .catch(() => undefined)
    setInstalled(false)
    void loadInstalled()
      .then((ids) => {
        if (alive) setInstalled(ids.has(menuSongId))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [menuSongId])

  useLayoutEffect(() => {
    if (!menu) return
    const rect = menuRef.current?.getBoundingClientRect()
    if (!rect) return
    const margin = 8
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin)
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin)
    setLeft(Math.min(Math.max(margin, menu.x), maxLeft))
    setTop(Math.min(Math.max(margin, menu.y), maxTop))
  }, [menu, error, submenu])

  useEffect(() => {
    if (!menu) return
    const firstItem = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
    firstItem?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    const onPointerDown = (event: PointerEvent): void => {
      const node = menuRef.current
      if (node && event.target instanceof Node && node.contains(event.target)) return
      close()
    }
    const onDismiss = (): void => close()
    const onScroll = (event: Event): void => {
      const target = event.target
      if (target instanceof Element && target.closest('.lyrics-panel')) return
      close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onDismiss)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onDismiss)
      window.removeEventListener('scroll', onScroll, true)
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [menu, close])

  async function run(action: () => void | Promise<void>): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
      close()
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  async function addToPlaylist(playlist: LocalPlaylist): Promise<void> {
    if (!menuSong) return
    await run(async () => {
      await window.tosho.saveLocalPlaylist({
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        kind: 'static',
        songs: [...playlist.songs, menuSong],
        rules: playlist.rules,
        match: playlist.match,
        source: playlist.source
      })
      await onPlaylistsChanged()
      close()
    })
  }

  async function addToServerPlaylist(playlist: PlaylistSummary): Promise<void> {
    if (!menuSong) return
    await run(async () => {
      await window.tosho.addServerPlaylistSongs(playlist.id, [menuSong.id])
      await onPlaylistsChanged()
      close()
    })
  }

  function createPlaylist(): void {
    if (!menuSong) return
    const name = newName.trim()
    if (!name) {
      setError('Give the playlist a name.')
      return
    }
    void run(async () => {
      await window.tosho.saveLocalPlaylist({ name, kind: 'static', songs: [menuSong] })
      await onPlaylistsChanged()
      close()
    })
  }

  function toggleSubmenu(key: Exclude<SubmenuKey, null>): void {
    setError(null)
    setSubmenu((open) => (open === key ? null : key))
  }

  function uninstall(): void {
    if (!menuSong) return
    void run(async () => {
      await window.tosho.uninstallSongs([menuSong.id])
      window.dispatchEvent(new Event('tosho:installed-changed'))
    })
  }

  function startRadio(): void {
    if (!menuSong) return
    void run(async () => {
      const pool = await buildSongRadio(menuSong)
      if (pool.length > 0) player.start(pool, 0, { shuffle: true, randomStart: true })
      else player.start([menuSong], 0)
    })
  }

  function copyInfo(): void {
    if (!menuSong) return
    const text = `${menuSong.title} — ${menuSong.artist}${menuSong.album ? ` · ${menuSong.album}` : ''}`
    void navigator.clipboard.writeText(text).catch(() => undefined)
    close()
  }

  const staticPlaylists = localPlaylists.filter((item) => item.kind === 'static')
  const song = menuSong
  const flipSub = left + 240 + 260 > window.innerWidth
  const upSub = top + 340 > window.innerHeight
  const subClass = `song-menu-sub${flipSub ? ' is-flip' : ''}${upSub ? ' is-up' : ''}`

  return (
    <SongMenuContext.Provider value={{ openSongMenu }}>
      {children}

      {song && (
        <div
          className="song-menu"
          role="menu"
          aria-label={`Actions for ${song.title}`}
          ref={menuRef}
          style={{ left, top }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            role="menuitem"
            className="song-menu-item"
            disabled={busy}
            onClick={() => void run(() => player.enqueue([song], true))}
          >
            Play next
          </button>
          <button
            type="button"
            role="menuitem"
            className="song-menu-item"
            disabled={busy}
            onClick={() => void run(() => player.enqueue([song], false))}
          >
            Add to queue
          </button>

          <div className="song-menu-sep" role="separator" />

          <div
            className="song-menu-group"
            onMouseEnter={() => setSubmenu('playlist')}
            onMouseLeave={() => setSubmenu((cur) => (cur === 'playlist' ? null : cur))}
          >
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              aria-haspopup="menu"
              aria-expanded={submenu === 'playlist'}
              onClick={() => toggleSubmenu('playlist')}
            >
              Add to playlist
              <span className="song-menu-hint" aria-hidden="true">
                ▸
              </span>
            </button>
            {submenu === 'playlist' && (
              <div className={subClass} role="menu" aria-label="Add to playlist">
                <p className="song-menu-title">Add to playlist</p>
                {staticPlaylists.length === 0 && serverPlaylists.length === 0 && (
                  <p className="song-menu-hint">No playlists yet. Make one below.</p>
                )}
                {staticPlaylists.map((playlist) => {
                  const already = playlist.songs.some((item) => item.id === song.id)
                  return (
                    <button
                      key={playlist.id}
                      type="button"
                      role="menuitem"
                      className="song-menu-item"
                      disabled={busy || already}
                      onClick={() => void addToPlaylist(playlist)}
                    >
                      <span className="song-menu-name">{playlist.name}</span>
                      {already && <span className="song-menu-hint">In playlist</span>}
                    </button>
                  )
                })}
                {serverPlaylists.map((playlist) => (
                  <button
                    key={`server-${playlist.id}`}
                    type="button"
                    role="menuitem"
                    className="song-menu-item"
                    disabled={busy}
                    onClick={() => void addToServerPlaylist(playlist)}
                  >
                    <span className="song-menu-name">{playlist.name}</span>
                    <span className="song-menu-hint">Server</span>
                  </button>
                ))}
                <div className="song-menu-form">
                  <input
                    className="song-menu-input"
                    placeholder="New playlist name"
                    aria-label="New playlist name"
                    autoComplete="off"
                    spellCheck={false}
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        createPlaylist()
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="song-menu-item song-menu-create"
                    disabled={busy}
                    onClick={createPlaylist}
                  >
                    Create
                  </button>
                </div>
              </div>
            )}
          </div>

          {!song.streamUrl && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const next = !starred
                  await window.tosho.setStar({ id: song.id, kind: 'song', starred: next })
                  setStarred(next)
                  emitStarChanged(song.id, next)
                })
              }
            >
              {starred ? 'Remove from favorites' : 'Add to favorites'}
            </button>
          )}
          {!song.streamUrl && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const ids = await window.tosho.setTasteExcluded(song.id, !excluded)
                  setExcluded(Array.isArray(ids) && ids.includes(song.id))
                })
              }
            >
              {excluded ? 'Include in taste profile' : 'Exclude from taste profile'}
            </button>
          )}
          {installed && !song.streamUrl && !document.documentElement.classList.contains('is-ios') && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={uninstall}
            >
              Uninstall from computer
            </button>
          )}

          <div className="song-menu-sep" role="separator" />

          <div
            className="song-menu-group"
            onMouseEnter={() => setSubmenu('sleep')}
            onMouseLeave={() => setSubmenu((cur) => (cur === 'sleep' ? null : cur))}
          >
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              aria-haspopup="menu"
              aria-expanded={submenu === 'sleep'}
              onClick={() => toggleSubmenu('sleep')}
            >
              Sleep timer
              <span className="song-menu-hint" aria-hidden="true">
                ▸
              </span>
            </button>
            {submenu === 'sleep' && (
              <div className={subClass} role="menu" aria-label="Sleep timer">
                <button
                  type="button"
                  role="menuitem"
                  className="song-menu-item"
                  disabled={busy}
                  onClick={() => void run(() => player.setSleepTimer(15))}
                >
                  Sleep timer: 15 minutes
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="song-menu-item"
                  disabled={busy}
                  onClick={() => void run(() => player.setSleepTimer(30))}
                >
                  Sleep timer: 30 minutes
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="song-menu-item"
                  disabled={busy}
                  onClick={() => void run(() => player.setSleepTimer('end'))}
                >
                  Stop at end of track
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="song-menu-item"
                  disabled={busy}
                  onClick={() => void run(() => player.setSleepTimer(null))}
                >
                  Turn off sleep timer
                </button>
              </div>
            )}
          </div>

          <div className="song-menu-sep" role="separator" />

          {song.artistId && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={() => void run(() => onOpenArtist(song.artistId as string))}
            >
              Go to artist
            </button>
          )}
          {song.albumId && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={() => void run(() => onOpenAlbum(song.albumId as string))}
            >
              Go to album
            </button>
          )}
          {!song.streamUrl && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={startRadio}
            >
              Play song radio
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="song-menu-item"
            disabled={busy}
            onClick={() => {
              setCreditsSong(song)
              close()
            }}
          >
            View credits
          </button>
          {!song.streamUrl && (
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={busy}
              onClick={copyInfo}
            >
              Copy track info (share)
            </button>
          )}

          {error && (
            <p className="song-menu-hint song-menu-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {creditsSong && <SongCredits song={creditsSong} onClose={() => setCreditsSong(null)} />}
    </SongMenuContext.Provider>
  )
}
