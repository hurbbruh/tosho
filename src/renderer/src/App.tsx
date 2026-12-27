import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AppSettings,
  CastCommand,
  CastInfo,
  CastState,
  InstallProgress,
  LocalPlaylist,
  MiniCommand,
  MiniPlayerState,
  PlaylistSummary,
  Podcast,
  PodcastEpisode,
  Session,
  SettingsPatch
} from '../../shared/types'
import logoUrl from './assets/logo.png'
import { announce } from './a11y'
import { moveFocusByArrow } from './spatialNav'
import { Icon } from './components/Icon'
import type { IconName } from './components/Icon'
import { CastDialog } from './components/CastDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ImportModal } from './components/ImportModal'
import { LyricsPanel } from './components/LyricsPanel'
import { Onboarding } from './components/Onboarding'
import { NowPlayingCard } from './components/NowPlayingCard'
import { PlayerBar } from './components/PlayerBar'
import { PhoneMiniPlayer } from './components/PhoneMiniPlayer'
import { QueuePanel } from './components/QueuePanel'
import { ShortcutsModal } from './components/ShortcutsModal'
import { SongMenuProvider } from './components/SongMenu'
import { randomCatPersonality } from '../../shared/cats'
import { BASE_DARK, potionForTheme, resolveCatTheme, resolveTheme } from '../../shared/themes'
import { coverArtUrl, playlistCoverUrl } from './format'
import { runRemote } from './remote'
import { activateCarPlaySession, usePhoneCarPlay } from './ios/carplay'
import { listenAudioSession, startSystemAudioSession, systemAudioState } from './ios/audioSession'
import { StatsProvider } from './stats'
import { usePlayer } from './usePlayer'
import { AlbumDetailView } from './views/AlbumDetailView'
import { AlbumsView } from './views/AlbumsView'
import { ArtistDetailView } from './views/ArtistDetailView'
import { ArtistsView } from './views/ArtistsView'
import { FavoritesView } from './views/FavoritesView'
import { FoldersView } from './views/FoldersView'
import { GenreDetailView } from './views/GenreDetailView'
import { GenresView } from './views/GenresView'
import { HomeView } from './views/HomeView'
import { LegalView } from './views/LegalView'
import { LoginScreen } from './views/LoginScreen'
import { PlaylistDetailView } from './views/PlaylistDetailView'
import { PlaylistsView } from './views/PlaylistsView'
import { CreatorDetailView } from './views/CreatorDetailView'
import { PodcastDetailView } from './views/PodcastDetailView'
import { PodcastsView } from './views/PodcastsView'
import { RadioView } from './views/RadioView'
import { SearchView } from './views/SearchView'
import { SettingsView } from './views/SettingsView'
import { SmartPlaylistEditorView } from './views/SmartPlaylistEditorView'
import { TracksView } from './views/TracksView'

type View =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'favorites' }
  | { kind: 'albums' }
  | { kind: 'tracks' }
  | { kind: 'artists' }
  | { kind: 'genres' }
  | { kind: 'folders' }
  | { kind: 'radio' }
  | { kind: 'podcasts' }
  | { kind: 'podcast'; id: string }
  | { kind: 'creator'; id: string }
  | { kind: 'album'; id: string }
  | { kind: 'artist'; id: string }
  | { kind: 'genre'; name: string }
  | { kind: 'folder'; id: string }
  | { kind: 'playlist'; id: string; local: boolean }
  | { kind: 'playlists' }
  | { kind: 'smart-editor'; id: string | null }
  | { kind: 'settings' }
  | { kind: 'legal' }

const FALLBACK_SETTINGS: AppSettings = {
  walkthroughDone: false,
  consentAcceptedAt: null,
  enableRandomMix: true,
  enableShuffleToggle: true,
  sleepTimerEnabled: true,
  autoDjEnabled: true,
  visualizerEnabled: true,
  visualizerStyle: 'butterchurn',
  playbarPosition: 'bottom',
  playbarStyle: 'classic',
  progressStyle: 'bar',
  blackCatMode: false,
  catPersonality: 'witch',
  catFullControl: false,
  keyboardShortcuts: true,
  screenReader: false,
  reduceMotion: false,
  highContrast: false,
  butterchurnPreset: '',
  themePreset: 'base',
  customTheme: { ...BASE_DARK },
  catTheme: 'follow',
  customCat: { fur: '#1b1329', eyes: '#ffd166', accent: '#ffb454' },
  catPattern: 'stripes',
  flavoredHat: true,
  flavoredCauldron: true,
  calmMotion: true,
  audioPreset: 'flat',
  customEq: { low: 0, mid: 0, high: 0 },
  savedEqPresets: [],
  spatialAudio: false,
  monoAudio: false,
  outputGainDb: 0,
  lyricsEnabled: true,
  lyricsProviders: ['lrclib', 'lyricsovh', 'genius', 'musixmatch', 'azlyrics', 'letras'],
  spotifyClientId: '',
  spotifyClientSecret: '',
  installDir: '',
  backupEnabled: true,
  scrobbleToServer: false,
  playlistPins: [],
  playlistOrder: [],
  crossfadeSeconds: 0,
  playbackSpeed: 1,
  pitchSemitones: 0
}

type NavId =
  | 'home'
  | 'search'
  | 'favorites'
  | 'albums'
  | 'tracks'
  | 'artists'
  | 'genres'
  | 'folders'
  | 'radio'
  | 'podcasts'
  | 'playlists'
  | 'settings'

const LIBRARY_NAV: Array<{ id: NavId; label: string; icon: IconName; view: View }> = [
  { id: 'home', label: 'Home', icon: 'home', view: { kind: 'home' } },
  { id: 'search', label: 'Search', icon: 'search', view: { kind: 'search' } },
  { id: 'favorites', label: 'Favorites', icon: 'heart', view: { kind: 'favorites' } },
  { id: 'albums', label: 'Albums', icon: 'albums', view: { kind: 'albums' } },
  { id: 'tracks', label: 'Tracks', icon: 'tracks', view: { kind: 'tracks' } },
  { id: 'artists', label: 'Artists', icon: 'artists', view: { kind: 'artists' } },
  { id: 'genres', label: 'Genres', icon: 'genres', view: { kind: 'genres' } },
  { id: 'folders', label: 'Folders', icon: 'folders', view: { kind: 'folders' } },
  { id: 'radio', label: 'Radio Stations', icon: 'radio', view: { kind: 'radio' } },
  { id: 'podcasts', label: 'Podcasts', icon: 'podcast', view: { kind: 'podcasts' } }
]

const PHONE_TABS: Array<{ id: NavId; label: string; icon: IconName; view: View }> = [
  ...LIBRARY_NAV.filter(
    (item) => item.id === 'home' || item.id === 'search' || item.id === 'albums' || item.id === 'artists'
  ),
  { id: 'playlists', label: 'Playlists', icon: 'playlist', view: { kind: 'playlists' } }
]
const PHONE_MORE_NAV = LIBRARY_NAV.filter((item) => !PHONE_TABS.some((tab) => tab.id === item.id))

function applyThemeToDocument(preset: string, custom: AppSettings['customTheme']): void {
  const root = document.documentElement
  const resolved = resolveTheme(preset, custom)
  const c = resolved.colors
  root.dataset.themed = 'true'
  root.dataset.theme = resolved.id
  root.dataset.light = resolved.light ? 'true' : 'false'
  root.style.setProperty('--bg', c.bg)
  root.style.setProperty('--surface', c.surface)
  root.style.setProperty('--surface-soft', c.surfaceSoft)
  root.style.setProperty('--border', c.border)
  root.style.setProperty('--text', c.text)
  root.style.setProperty('--muted', c.muted)
  root.style.setProperty('--faint', c.faint)
  root.style.setProperty('--accent', c.accent)
  root.style.setProperty('--accent-strong', c.accentStrong)
  root.style.setProperty('--accent-ink', c.accentInk)
  root.style.setProperty('--danger', c.danger)
  root.style.setProperty('--potion', potionForTheme(resolved.id) ?? c.accent)
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [booting, setBooting] = useState(true)

  const themePreset = settings?.themePreset ?? 'base'
  const customTheme = settings?.customTheme ?? FALLBACK_SETTINGS.customTheme
  const themeKey = `${themePreset}|${JSON.stringify(customTheme)}`
  useEffect(() => {
    applyThemeToDocument(themePreset, customTheme)
  }, [themeKey])

  useEffect(() => {
    document.documentElement.dataset.calm = settings?.calmMotion ? 'true' : 'false'
  }, [settings?.calmMotion])

  useEffect(() => {
    let alive = true
    window.tosho
      .getSession()
      .then((saved) => {
        if (alive) setSession(saved)
      })
      .catch(() => {
        if (alive) setSession(null)
      })
      .finally(() => {
        if (alive) setBooting(false)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!session) {
      setSettings(null)
      return
    }
    let alive = true
    window.tosho
      .getSettings()
      .then((loaded) => {
        if (alive) setSettings(loaded)
      })
      .catch((error: unknown) => {
        console.error('Could not load settings:', error)
        if (alive) setSettings(FALLBACK_SETTINGS)
      })
    return () => {
      alive = false
    }
  }, [session])

  const saveTicketRef = useRef(0)
  const updateSettings = useCallback(async (patch: SettingsPatch): Promise<void> => {
    const nextPatch =
      patch.catPersonality === 'random' ? { ...patch, catPersonality: randomCatPersonality() } : patch
    setSettings((previous) => (previous ? { ...previous, ...nextPatch } : previous))
    const ticket = ++saveTicketRef.current
    try {
      const saved = await window.tosho.saveSettings(nextPatch)
      if (ticket === saveTicketRef.current) setSettings(saved)
    } catch (error) {
      console.error('Could not save settings:', error)
    }
  }, [])

  if (booting) {
    return (
      <div className="boot-screen">
        <img src={logoUrl} alt="" draggable={false} />
        <span>Opening tosho…</span>
      </div>
    )
  }

  if (!session) {
    return <LoginScreen onLoggedIn={setSession} />
  }

  if (!settings) {
    return (
      <div className="boot-screen">
        <img src={logoUrl} alt="" draggable={false} />
        <span>Loading your settings…</span>
      </div>
    )
  }

  async function handleLogout(): Promise<void> {
    try {
      await window.tosho.logout()
    } catch (error) {
      console.error('Sign out failed:', error)
    } finally {
      setSession(null)
      setSettings(null)
    }
  }

  async function handleDeleteLocalData(): Promise<void> {
    try {
      await window.tosho.resetLocalData()
    } catch (error) {
      console.error('Could not delete local data:', error)
    } finally {
      setSession(null)
      setSettings(null)
    }
  }

  return (
    <Library
      session={session}
      settings={settings}
      onSettingsChange={updateSettings}
      onLogout={handleLogout}
      onDeleteLocalData={handleDeleteLocalData}
    />
  )
}

interface LibraryProps {
  session: Session
  settings: AppSettings
  onSettingsChange: (patch: SettingsPatch) => Promise<void>
  onLogout: () => Promise<void>
  onDeleteLocalData: () => Promise<void>
}

interface SidebarPlaylistEntry {
  key: string
  local: boolean
  id: string
  name: string
  coverArt: string | null
  kind: 'static' | 'smart' | 'server'
  count: string | number
  pinned: boolean
}

function sortSidebarPlaylists(
  entries: SidebarPlaylistEntry[],
  pins: string[],
  order: string[]
): SidebarPlaylistEntry[] {
  const pinSet = new Set(pins)
  const rank = new Map(order.map((key, index) => [key, index]))
  return [...entries].sort((a, b) => {
    const aPinned = pinSet.has(a.key)
    const bPinned = pinSet.has(b.key)
    if (aPinned !== bPinned) return aPinned ? -1 : 1
    const aRank = rank.get(a.key)
    const bRank = rank.get(b.key)
    if (aRank === undefined && bRank === undefined) return 0
    if (aRank === undefined) return 1
    if (bRank === undefined) return -1
    return aRank - bRank
  })
}

function activeNavFor(view: View): NavId {
  switch (view.kind) {
    case 'album':
      return 'albums'
    case 'artist':
      return 'artists'
    case 'genre':
      return 'genres'
    case 'folder':
      return 'folders'
    case 'podcast':
    case 'creator':
      return 'podcasts'
    case 'playlist':
    case 'smart-editor':
      return 'playlists'
    case 'settings':
    case 'legal':
      return 'settings'
    default:
      return view.kind
  }
}

function Library({ session, settings, onSettingsChange, onLogout, onDeleteLocalData }: LibraryProps) {
  const [view, setView] = useState<View>({ kind: 'home' })
  const [history, setHistory] = useState<View[]>([])
  const [localPlaylists, setLocalPlaylists] = useState<LocalPlaylist[]>([])
  const [serverPlaylists, setServerPlaylists] = useState<PlaylistSummary[]>([])
  const [serverCovers, setServerCovers] = useState<Record<string, string>>({})
  const [playlistNotice, setPlaylistNotice] = useState<string | null>(null)
  const [podcasts, setPodcasts] = useState<Podcast[]>([])
  const [podcastsLoading, setPodcastsLoading] = useState(true)
  const [podcastsError, setPodcastsError] = useState<string | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [sidePanel, setSidePanel] = useState<'queue' | 'lyrics' | null>(null)
  const [smartCelebration, setSmartCelebration] = useState<{ id: string; at: number } | null>(null)
  const [playlistMenu, setPlaylistMenu] = useState<{ key: string; x: number; y: number } | null>(null)
  const [draggingPlaylistKey, setDraggingPlaylistKey] = useState<string | null>(null)
  const [playlistDrop, setPlaylistDrop] = useState<{ key: string; after: boolean } | null>(null)
  const [playlistDeleteTarget, setPlaylistDeleteTarget] = useState<SidebarPlaylistEntry | null>(null)
  const [playlistDeleting, setPlaylistDeleting] = useState(false)
  const [playlistDeleteError, setPlaylistDeleteError] = useState<string | null>(null)
  const [newPlaylistMenu, setNewPlaylistMenu] = useState<{ x: number; y: number } | null>(null)
  const [newPlaylistDialog, setNewPlaylistDialog] = useState(false)
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [newPlaylistBusy, setNewPlaylistBusy] = useState(false)
  const [newPlaylistError, setNewPlaylistError] = useState<string | null>(null)
  const playlistMenuRef = useRef<HTMLDivElement>(null)
  const newPlaylistMenuRef = useRef<HTMLDivElement>(null)
  const newPlaylistInputRef = useRef<HTMLInputElement>(null)
  const [showTour, setShowTour] = useState(!settings.walkthroughDone)
  const [signingOut, setSigningOut] = useState(false)
  const [genreVersion, setGenreVersion] = useState(0)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [liveText, setLiveText] = useState('')
  const [install, setInstall] = useState<InstallProgress | null>(null)
  const [installDone, setInstallDone] = useState(false)
  const [cast, setCast] = useState<CastInfo | null>(null)
  const [showCast, setShowCast] = useState(false)
  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const [phoneMiniOpen, setPhoneMiniOpen] = useState(false)
  const [phoneMoreOpen, setPhoneMoreOpen] = useState(false)
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false)
  const phoneMoreRef = useRef<HTMLDivElement>(null)
  const phoneMoreButtonRef = useRef<HTMLButtonElement>(null)
  const miniOnReturnRef = useRef(false)
  const installHideRef = useRef(0)
  const contentRef = useRef<HTMLElement>(null)
  const player = usePlayer(settings, `${session.serverUrl}|${session.username}`)
  usePhoneCarPlay(player, localPlaylists, serverPlaylists, serverCovers)
  const showQueue = sidePanel === 'queue'
  const showLyrics = sidePanel === 'lyrics'
  const screenReaderRef = useRef(settings.screenReader)
  screenReaderRef.current = settings.screenReader

  useEffect(() => {
    if (!player.currentSong) setNowPlayingOpen(false)
  }, [player.currentSong])

  useEffect(() => {
    if (!phoneMoreOpen) return
    const node = phoneMoreRef.current
    const first = node?.querySelector<HTMLElement>('button:not(:disabled), [href], input:not(:disabled)')
    first?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setPhoneMoreOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      phoneMoreButtonRef.current?.focus({ preventScroll: true })
    }
  }, [phoneMoreOpen])

  const resolvedTheme = useMemo(
    () => resolveTheme(settings.themePreset, settings.customTheme),
    [settings.themePreset, settings.customTheme]
  )
  const catColors = resolveCatTheme(
    settings.catTheme,
    settings.customCat,
    resolvedTheme.colors,
    resolvedTheme.light
  )
  const shellStyle = {
    '--cat-fur': catColors.fur,
    '--cat-eye': catColors.eyes,
    '--cat-accent': catColors.accent,
    '--cat-bubble-bg': resolvedTheme.light ? resolvedTheme.colors.surface : '#f7ecff',
    '--cat-bubble-text': resolvedTheme.light ? resolvedTheme.colors.text : '#241431'
  } as React.CSSProperties

  useEffect(() => {
    const onAnnounce = (event: Event): void => {
      if (!screenReaderRef.current || document.documentElement.classList.contains('is-ios')) return
      const text = (event as CustomEvent<string>).detail
      if (typeof text === 'string' && text) setLiveText((previous) => (previous === text ? `${text}\u200b` : text))
    }
    window.addEventListener('tosho:announce', onAnnounce)
    return () => window.removeEventListener('tosho:announce', onAnnounce)
  }, [])

  useEffect(() => {
    return window.tosho.onInstallProgress((progress) => {
      window.clearTimeout(installHideRef.current)
      if (progress.cancelled) {
        setInstall({ ...progress, title: 'Download cancelled', done: 0, total: 0 })
        setInstallDone(true)
        installHideRef.current = window.setTimeout(() => {
          setInstall(null)
          setInstallDone(false)
        }, 2600)
        return
      }
      if (progress.title === '' && progress.done >= progress.total) {
        setInstall(progress)
        setInstallDone(true)
        window.dispatchEvent(new Event('tosho:installed-changed'))
        announce('Download complete')
        installHideRef.current = window.setTimeout(() => {
          setInstall(null)
          setInstallDone(false)
        }, 2200)
        return
      }
      setInstallDone(false)
      setInstall(progress)
    })
  }, [])

  useEffect(() => {
    let alive = true
    const off = window.tosho.onGenreProgress((progress) => {
      if (!alive) return
      if (!progress.running && progress.matched > 0) setGenreVersion((value) => value + 1)
    })
    window.tosho
      .enrichGenres()
      .then((progress) => {
        if (alive && progress.matched > 0) setGenreVersion((value) => value + 1)
      })
      .catch(() => undefined)
    return () => {
      alive = false
      off()
    }
  }, [])

  useEffect(() => {
    if (!player.gemNotice) return
    const timer = window.setTimeout(() => player.dismissGemNotice(), 11_000)
    return () => window.clearTimeout(timer)
  }, [player.gemNotice, player.dismissGemNotice])

  const playerRef = useRef(player)
  playerRef.current = player
  const resumeAfterCallRef = useRef(false)
  const interruptionSourcesRef = useRef(new Map<string, boolean>())
  useEffect(() => {
    if (!isPhoneApp) return
    let disposed = false
    let stopNative: (() => void) | null = null
    const sources = interruptionSourcesRef.current

    const beginInterruption = (source: string, canResume: boolean): void => {
      if (!canResume) {
        sources.clear()
        resumeAfterCallRef.current = false
        playerRef.current.pause()
        return
      }
      if (sources.has(source)) return
      const first = sources.size === 0
      sources.set(source, canResume)
      if (first) resumeAfterCallRef.current = canResume && Boolean(playerRef.current.playIntentRef.current)
      else if (!canResume) resumeAfterCallRef.current = false
      if (!first) return
      const audio = playerRef.current.audioRef.current
      if (audio && !audio.paused) audio.pause()
    }

    const endInterruption = (source: string, shouldResume: boolean): void => {
      if (!sources.has(source)) return
      const canResume = Boolean(sources.get(source)) && shouldResume
      sources.delete(source)
      if (!canResume) resumeAfterCallRef.current = false
      if (sources.size > 0) return
      const resume = resumeAfterCallRef.current && Boolean(playerRef.current.playIntentRef.current)
      resumeAfterCallRef.current = false
      if (resume) playerRef.current.resumeAfterInterruption()
    }

    const stopSystem = startSystemAudioSession((state) => {
      if (state === 'interrupted') {
        beginInterruption('system', true)
        return
      }
      if (sources.has('system')) endInterruption('system', true)
    })

    const onVisibility = (): void => {
      if (document.visibilityState !== 'visible') return
      if (systemAudioState() !== 'interrupted') sources.delete('system')
      sources.delete('audio')
      if (sources.size > 0) return
      if (!resumeAfterCallRef.current) return
      resumeAfterCallRef.current = false
      if (playerRef.current.playIntentRef.current) playerRef.current.resumeAfterInterruption()
    }
    document.addEventListener('visibilitychange', onVisibility)

    listenAudioSession({
      onInterruption: (event) => {
        const source = event.kind ?? 'audio'
        if (event.phase === 'began') {
          beginInterruption(source, !event.route)
          return
        }
        if (event.phase === 'ended') endInterruption(source, Boolean(event.shouldResume))
      },
      onRouteLost: () => {
        resumeAfterCallRef.current = false
        sources.clear()
        playerRef.current.pause()
      }
    })
      .then((off) => {
        if (disposed) off()
        else stopNative = off
      })
      .catch(() => undefined)

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      stopSystem()
      if (stopNative) stopNative()
    }
  }, [isPhoneApp])
  const sidePanelRef = useRef(sidePanel)
  sidePanelRef.current = sidePanel
  const lastVolumeRef = useRef(0.8)
  useEffect(() => {
    if (player.volume > 0.05) lastVolumeRef.current = player.volume
  }, [player.volume])
  useEffect(() => {
    if (isPhoneApp) return
    if (!settings.keyboardShortcuts) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const p = playerRef.current
      const key = event.key
      const lower = key.toLowerCase()
      const inField = Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'))

      if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        if (inField) return
        if (event.shiftKey) {
          event.preventDefault()
          if (key === 'ArrowRight') {
            p.seek(p.currentTime + 5)
            announce(`Seek ${Math.round(p.currentTime + 5)} seconds`)
          } else if (key === 'ArrowLeft') {
            const to = Math.max(0, p.currentTime - 5)
            p.seek(to)
            announce(`Seek ${Math.round(to)} seconds`)
          } else if (key === 'ArrowUp') {
            const next = Math.min(1, Math.round((p.volume + 0.05) * 100) / 100)
            p.setVolume(next)
            announce(`Volume ${Math.round(next * 100)} percent`)
          } else {
            const next = Math.max(0, Math.round((p.volume - 0.05) * 100) / 100)
            p.setVolume(next)
            announce(`Volume ${Math.round(next * 100)} percent`)
          }
          return
        }
        if (document.querySelector('.viz-overlay')) return
        const direction = key === 'ArrowUp' ? 'up' : key === 'ArrowDown' ? 'down' : key === 'ArrowLeft' ? 'left' : 'right'
        event.preventDefault()
        moveFocusByArrow(direction)
        return
      }

      if (inField) return
      if (document.querySelector('.modal-backdrop, .viz-overlay')) return

      if (key === ' ' || key === 'Spacebar') {
        if (target?.closest?.('button, a')) return
        event.preventDefault()
        p.toggle()
        return
      }
      if (lower === 'n') {
        event.preventDefault()
        p.next()
      } else if (lower === 'p') {
        event.preventDefault()
        p.previous()
      } else if (lower === 'm') {
        event.preventDefault()
        if (p.volume > 0) {
          lastVolumeRef.current = p.volume
          p.setVolume(0)
          announce('Muted')
        } else {
          const restored = lastVolumeRef.current > 0.05 ? lastVolumeRef.current : 0.8
          p.setVolume(restored)
          announce(`Unmuted. Volume ${Math.round(restored * 100)} percent`)
        }
      } else if (lower === 'l') {
        event.preventDefault()
        p.cycleRepeat()
        const nextMode = p.repeatMode === 'off' ? 'all' : p.repeatMode === 'all' ? 'one' : 'off'
        announce(
          nextMode === 'one'
            ? 'Song loop on'
            : nextMode === 'all'
              ? 'Playlist loop on'
              : 'Loop off'
        )
      } else if (lower === 's') {
        event.preventDefault()
        if (p.queue.length === 0) return
        const wasShuffle = p.shuffleActive
        p.toggleShuffle()
        announce(wasShuffle ? 'Shuffle off' : 'Shuffle on')
      } else if (lower === 'q') {
        event.preventDefault()
        setSidePanel((open) => (open === 'queue' ? null : 'queue'))
      } else if (lower === 'y') {
        if (!settings.lyricsEnabled) return
        event.preventDefault()
        setSidePanel((open) => (open === 'lyrics' ? null : 'lyrics'))
      } else if (lower === 'f') {
        if (!settings.visualizerEnabled) return
        event.preventDefault()
        window.dispatchEvent(new Event('tosho:open-visualizer'))
      } else if (key === '?' || lower === 'h') {
        event.preventDefault()
        setShowShortcuts((open) => !open)
      } else if (key === 'Escape') {
        if (sidePanelRef.current) {
          event.preventDefault()
          setSidePanel(null)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPhoneApp, settings.keyboardShortcuts, settings.lyricsEnabled, settings.visualizerEnabled])

  const casting = Boolean(cast?.running) && !cast?.airplay
  const castingRef = useRef(false)
  castingRef.current = casting
  const themeRef = useRef(resolvedTheme)
  themeRef.current = resolvedTheme

  useEffect(() => {
    let alive = true
    const load = (): void => {
      window.tosho
        .getCastInfo()
        .then((info) => {
          if (!alive) return
          setCast((previous) =>
            previous && JSON.stringify(previous) === JSON.stringify(info) ? previous : info
          )
        })
        .catch(() => undefined)
    }
    load()
    const timer = window.setInterval(load, 2000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const audio = player.audioRef.current
    if (audio) audio.muted = casting
  }, [casting, player.audioRef, player.currentSong?.id, player.isPlaying])

  useEffect(() => {
    return window.tosho.onCastCommand((command: CastCommand) => {
      const p = playerRef.current
      if (command.action === 'toggle') p.toggle()
      else if (command.action === 'next') p.next()
      else if (command.action === 'previous') p.previous()
      else if (command.action === 'seek' && typeof command.value === 'number') p.seek(command.value)
      else if (command.action === 'setVolume' && typeof command.value === 'number') p.setVolume(command.value)
      else if (command.action === 'toggleShuffle') p.toggleShuffle()
      else if (command.action === 'cycleRepeat') p.cycleRepeat()
    })
  }, [])

  useEffect(() => {
    return window.tosho.onMiniCommand((command: MiniCommand) => {
      const p = playerRef.current
      if (command.action === 'toggle') p.toggle()
      else if (command.action === 'next') p.next()
      else if (command.action === 'previous') p.previous()
      else if (command.action === 'seek' && typeof command.value === 'number') p.seek(command.value)
      else if (command.action === 'setVolume' && typeof command.value === 'number') p.setVolume(command.value)
      else if (command.action === 'toggleShuffle') p.toggleShuffle()
      else if (command.action === 'cycleRepeat') p.cycleRepeat()
    })
  }, [])

  useEffect(() => {
    if (!isPhoneApp) return
    const onVisibility = (): void => {
      const p = playerRef.current
      if (document.visibilityState === 'hidden') {
        if (p.currentSong && p.isPlaying) miniOnReturnRef.current = true
      } else if (miniOnReturnRef.current) {
        miniOnReturnRef.current = false
        if (p.currentSong && p.isPlaying) setPhoneMiniOpen(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const applyMediaSessionRef = useRef<() => void>(() => undefined)
  const mediaKeyRef = useRef('')
  const mediaStateRef = useRef('')
  useEffect(() => {
    if (isPhoneApp) {
      const updateTitle = (): void => {
        const song = playerRef.current.currentSong
        document.title = song ? `${song.title} · ${song.artist}` : 'Tosho'
      }
      updateTitle()
      return () => {
        document.title = 'Tosho'
      }
    }
  }, [isPhoneApp, player.currentSong?.id])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null): void => {
      try {
        ms.setActionHandler(action, handler)
      } catch {
      }
    }
    const registerHandlers = (): void => {
      set('play', () => {
        runRemote('play', () => {
          void activateCarPlaySession()
          const p = playerRef.current
          if (!p.isPlaying) p.play()
        })
      })
      set('pause', () => {
        runRemote('pause', () => {
          const p = playerRef.current
          if (p.silentHoldRef.current) return
          if (p.isPlaying) p.pause()
        })
      })
      set('nexttrack', () => {
        runRemote('next', () => {
          void activateCarPlaySession()
          playerRef.current.next()
        })
      })
      set('previoustrack', () => {
        runRemote('prev', () => {
          void activateCarPlaySession()
          playerRef.current.previous()
        })
      })
      set('seekto', (details) => {
        runRemote('seekto', () => {
          if (typeof details.seekTime === 'number') playerRef.current.seek(details.seekTime)
        })
      })
    }
    const apply = (): void => {
      const p = playerRef.current
      const song = p.currentSong
      if (!song) {
        mediaKeyRef.current = ''
        mediaStateRef.current = 'none'
        ms.metadata = null
        ms.playbackState = 'none'
        return
      }
      const key = `${song.id}|${song.title}|${song.artist}|${song.album}|${song.coverArt ?? ''}`
      if (key !== mediaKeyRef.current) {
        mediaKeyRef.current = key
        try {
          ms.metadata = new MediaMetadata({
            title: song.title,
            artist: song.artist,
            album: song.album || '',
            artwork: song.coverArt
              ? [{ src: coverArtUrl(song.coverArt, 512), sizes: '512x512', type: 'image/jpeg' }]
              : []
          })
        } catch {
        }
      }
      const nextState = p.isPlaying ? 'playing' : 'paused'
      if (nextState !== mediaStateRef.current) {
        mediaStateRef.current = nextState
        ms.playbackState = nextState
      }
      registerHandlers()
      const duration = p.duration || song.duration || 0
      if (duration > 0 && typeof ms.setPositionState === 'function') {
        try {
          ms.setPositionState({
            duration,
            playbackRate: 1,
            position: Math.min(Math.max(0, p.currentTime), duration)
          })
        } catch {
        }
      }
    }
    applyMediaSessionRef.current = apply
    const onPlaying = (event: Event): void => {
      const target = event.target as HTMLElement | null
      if (!target || target.tagName !== 'AUDIO') return
      apply()
    }
    document.addEventListener('playing', onPlaying, true)
    apply()
    return () => {
      document.removeEventListener('playing', onPlaying, true)
      applyMediaSessionRef.current = () => undefined
      mediaKeyRef.current = ''
      mediaStateRef.current = 'none'
      ms.metadata = null
      ms.playbackState = 'none'
      for (const action of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'] as MediaSessionAction[]) {
        set(action, null)
      }
    }
  }, [])

  useEffect(() => {
    applyMediaSessionRef.current()
  }, [player.currentSong?.id, player.isPlaying, Math.floor(player.currentTime), player.currentSong?.title, player.currentSong?.artist, player.currentSong?.album, player.currentSong?.coverArt, player.duration])

  useEffect(() => {
    const send = (): void => {
      const p = playerRef.current
      const song = p.currentSong
      const colors = themeRef.current.colors
      const duration = p.duration || song?.duration || 0
      const mini: MiniPlayerState = {
        title: song?.title ?? 'Nothing playing',
        artist: song?.artist ?? '',
        album: song?.album ?? '',
        coverArt: song?.coverArt ?? null,
        songId: song?.id ?? null,
        isPlaying: p.isPlaying,
        isBuffering: p.isBuffering,
        currentTime: p.currentTime,
        duration,
        volume: p.volume,
        shuffleActive: p.shuffleActive,
        repeatMode: p.repeatMode,
        hasSong: Boolean(song),
        canShuffle: p.queue.length >= 2,
        colors: {
          bg: colors.bg,
          surface: colors.surface,
          border: colors.border,
          text: colors.text,
          muted: colors.muted,
          accent: colors.accent,
          accentStrong: colors.accentStrong,
          accentInk: colors.accentInk
        }
      }
      window.tosho.updateMiniState(mini)
      window.tosho.updateThumbarState({ hasSong: Boolean(song), isPlaying: p.isPlaying })
      if (castingRef.current) {
        const castState: CastState = {
          songId: song && !song.streamUrl ? song.id : null,
          title: song?.title ?? 'Nothing playing',
          artist: song?.artist ?? '',
          album: song?.album ?? '',
          coverArt: song?.coverArt ?? null,
          isPlaying: p.isPlaying,
          currentTime: p.currentTime,
          duration,
          volume: p.volume,
          shuffleActive: p.shuffleActive,
          repeatMode: p.repeatMode,
          upNext: p.queue.slice(p.index + 1, p.index + 7).map((item) => ({
            title: item.title,
            artist: item.artist,
            duration: item.duration
          })),
          accent: colors.accent,
          accentInk: colors.accentInk,
          surface: colors.surface,
          text: colors.text
        }
        window.tosho.updateCastState(castState)
      }
    }
    send()
    const timer = window.setInterval(send, 400)
    return () => window.clearInterval(timer)
  }, [])

  const refreshLocalPlaylists = useCallback(async (): Promise<void> => {
    try {
      setLocalPlaylists(await window.tosho.getLocalPlaylists())
    } catch (error) {
      console.error('Could not load local playlists:', error)
    }
  }, [])

  const refreshServerPlaylists = useCallback(async (): Promise<void> => {
    try {
      setServerPlaylists(await window.tosho.getPlaylists())
    } catch {
      setServerPlaylists([])
    }
  }, [])

  const refreshServerCovers = useCallback(async (): Promise<void> => {
    try {
      setServerCovers(await window.tosho.getServerPlaylistCovers())
    } catch {
      setServerCovers({})
    }
  }, [])

  const refreshPlaylistData = useCallback(async (): Promise<void> => {
    await refreshLocalPlaylists()
    await refreshServerCovers()
    void refreshServerPlaylists()
  }, [refreshLocalPlaylists, refreshServerCovers, refreshServerPlaylists])

  useEffect(() => {
    void refreshLocalPlaylists()
    void refreshServerPlaylists()
    void refreshServerCovers()
  }, [refreshLocalPlaylists, refreshServerPlaylists, refreshServerCovers])

  const refreshPodcasts = useCallback(async (): Promise<void> => {
    try {
      setPodcasts(await window.tosho.getPodcasts())
      setPodcastsError(null)
    } catch (reason) {
      setPodcastsError(reason instanceof Error ? reason.message : 'Could not load your podcasts.')
    } finally {
      setPodcastsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshPodcasts()
  }, [refreshPodcasts])

  const [refreshTick, setRefreshTick] = useState(0)
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullRef = useRef<{ startY: number; startX: number; active: boolean; blocked: boolean } | null>(null)
  const pullDistRef = useRef(0)
  const swipeBackRef = useRef(false)
  const moreSwipeRef = useRef<{ startX: number; startY: number } | null>(null)
  const refreshTimerRef = useRef(0)

  useEffect(() => {
    return () => window.clearTimeout(refreshTimerRef.current)
  }, [])

  function refreshCurrentView(): void {
    window.clearTimeout(refreshTimerRef.current)
    setRefreshing(true)
    setPull(44)
    setRefreshTick((value) => value + 1)
    void refreshLocalPlaylists()
    void refreshServerPlaylists()
    void refreshServerCovers()
    void refreshPodcasts()
    setGenreVersion((value) => value + 1)
    window.dispatchEvent(new Event('tosho:installed-changed'))
    refreshTimerRef.current = window.setTimeout(() => {
      setRefreshing(false)
      setPull(0)
    }, 650)
  }

  function onContentTouchStart(event: React.TouchEvent<HTMLElement>): void {
    if (!isPhoneApp) return
    const touch = event.touches[0]
    if (!touch) return
    swipeBackRef.current = false
    const target = event.target as Element | null
    const blocked = Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'))
    const atTop = (contentRef.current?.scrollTop ?? 0) <= 0
    pullRef.current = {
      startY: touch.clientY,
      startX: touch.clientX,
      active: atTop && !refreshing,
      blocked
    }
    pullDistRef.current = 0
  }

  function onContentTouchMove(event: React.TouchEvent<HTMLElement>): void {
    const pullState = pullRef.current
    const touch = event.touches[0]
    if (!pullState || !touch || pullState.blocked) return
    const dxRaw = touch.clientX - pullState.startX
    const dyRaw = touch.clientY - pullState.startY
    if (
      !swipeBackRef.current &&
      dxRaw > 64 &&
      dxRaw > Math.abs(dyRaw) * 1.5 &&
      pullState.startX <= 56 &&
      history.length > 0
    ) {
      swipeBackRef.current = true
      pullDistRef.current = 0
      setPull(0)
      goBack()
      return
    }
    if (!pullState.active || refreshing || swipeBackRef.current) return
    const dy = dyRaw
    const dx = Math.abs(dxRaw)
    if (dy <= 0 || dx > dy) return
    const dist = Math.min(96, dy * 0.55)
    pullDistRef.current = dist
    setPull(dist)
  }

  function onContentTouchEnd(): void {
    const pullState = pullRef.current
    pullRef.current = null
    swipeBackRef.current = false
    if (!pullState || !pullState.active) return
    if (pullDistRef.current >= 64 && !refreshing) {
      refreshCurrentView()
    } else {
      setPull(0)
    }
    pullDistRef.current = 0
  }

  function onMoreTouchStart(event: React.TouchEvent<HTMLDivElement>): void {
    const touch = event.touches[0]
    if (!touch) return
    moreSwipeRef.current = { startX: touch.clientX, startY: touch.clientY }
  }

  function onMoreTouchEnd(event: React.TouchEvent<HTMLDivElement>): void {
    const start = moreSwipeRef.current
    moreSwipeRef.current = null
    const touch = event.changedTouches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.startX
    const dy = touch.clientY - start.startY
    if (dx > 64 && dx > Math.abs(dy) * 1.5 && start.startX <= 56) setPhoneMoreOpen(false)
  }

  const currentPodcastSong = player.currentSong
  useEffect(() => {
    const podcastId = currentPodcastSong?.podcastId
    const episodeId = currentPodcastSong?.episodeId
    if (!podcastId || !episodeId) return
    const audio = player.audioRef.current
    let lastSaved = -1
    let finished = false
    const save = (force: boolean): void => {
      if (finished || !audio) return
      const time = Math.floor(audio.currentTime)
      if (!Number.isFinite(time) || time < 0) return
      const total = Number.isFinite(audio.duration) ? audio.duration : currentPodcastSong.duration || 0
      const isFinished = total > 0 && time >= total * 0.95
      if (!force && time - lastSaved < 5) return
      if (time === lastSaved && !isFinished) return
      lastSaved = time
      finished = isFinished
      void window.tosho
        .updatePodcastEpisode(podcastId, episodeId, {
          position: time,
          played: true,
          finished: isFinished ? true : undefined
        })
        .catch(() => undefined)
      setPodcasts((list) =>
        list.map((podcast) =>
          podcast.id !== podcastId
            ? podcast
            : {
                ...podcast,
                episodes: podcast.episodes.map((episode) =>
                  episode.id !== episodeId
                    ? episode
                    : { ...episode, played: true, position: time, finished: episode.finished || isFinished }
                )
              }
        )
      )
    }
    const interval = window.setInterval(() => save(false), 5000)
    const onPause = (): void => save(true)
    const onEnded = (): void => save(true)
    audio?.addEventListener('pause', onPause)
    audio?.addEventListener('ended', onEnded)
    return () => {
      window.clearInterval(interval)
      audio?.removeEventListener('pause', onPause)
      audio?.removeEventListener('ended', onEnded)
      save(true)
    }
  }, [currentPodcastSong, player.audioRef])

  const playlistPins = useMemo(
    () => (Array.isArray(settings.playlistPins) ? settings.playlistPins : []),
    [settings.playlistPins]
  )
  const playlistOrder = useMemo(
    () => (Array.isArray(settings.playlistOrder) ? settings.playlistOrder : []),
    [settings.playlistOrder]
  )

  const sidebarPlaylists = useMemo<SidebarPlaylistEntry[]>(() => {
    const natural: SidebarPlaylistEntry[] = [
      ...localPlaylists.map((playlist) => ({
        key: `local:${playlist.id}`,
        local: true,
        id: playlist.id,
        name: playlist.name,
        coverArt: playlist.coverArt,
        kind: playlist.kind,
        count: playlist.kind === 'smart' ? 'Smart' : playlist.songs.length,
        pinned: false
      })),
      ...serverPlaylists.map((playlist) => ({
        key: `server:${playlist.id}`,
        local: false,
        id: playlist.id,
        name: playlist.name,
        coverArt: serverCovers[playlist.id] ?? null,
        kind: 'server' as const,
        count: playlist.songCount,
        pinned: false
      }))
    ]
    return sortSidebarPlaylists(natural, playlistPins, playlistOrder)
  }, [localPlaylists, serverPlaylists, serverCovers, playlistPins, playlistOrder])

  useEffect(() => {
    if (!playlistMenu) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPlaylistMenu(null)
    }
    const onPointerDown = (event: PointerEvent): void => {
      const node = playlistMenuRef.current
      if (node && event.target instanceof Node && node.contains(event.target)) return
      setPlaylistMenu(null)
    }
    const onDismiss = (): void => setPlaylistMenu(null)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onDismiss)
    window.addEventListener('scroll', onDismiss, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onDismiss)
      window.removeEventListener('scroll', onDismiss, true)
    }
  }, [playlistMenu])

  useEffect(() => {
    if (!newPlaylistMenu) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setNewPlaylistMenu(null)
    }
    const onPointerDown = (event: PointerEvent): void => {
      const node = newPlaylistMenuRef.current
      if (node && event.target instanceof Node && node.contains(event.target)) return
      setNewPlaylistMenu(null)
    }
    const onDismiss = (): void => setNewPlaylistMenu(null)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onDismiss)
    window.addEventListener('scroll', onDismiss, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onDismiss)
      window.removeEventListener('scroll', onDismiss, true)
    }
  }, [newPlaylistMenu])

  useEffect(() => {
    if (!newPlaylistDialog) return
    newPlaylistInputRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !newPlaylistBusy) {
        event.preventDefault()
        event.stopPropagation()
        setNewPlaylistDialog(false)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [newPlaylistDialog, newPlaylistBusy])

  function openNewPlaylistMenu(event: React.MouseEvent<HTMLButtonElement>): void {
    const rect = event.currentTarget.getBoundingClientRect()
    setPlaylistMenu(null)
    setNewPlaylistMenu({ x: rect.left, y: rect.bottom + 4 })
  }

  function startNewEmptyPlaylist(): void {
    setNewPlaylistMenu(null)
    setNewPlaylistName('')
    setNewPlaylistError(null)
    setNewPlaylistDialog(true)
  }

  function closeNewPlaylistDialog(): void {
    if (newPlaylistBusy) return
    setNewPlaylistDialog(false)
    setNewPlaylistError(null)
  }

  async function createEmptyPlaylist(): Promise<void> {
    if (newPlaylistBusy) return
    const name = newPlaylistName.trim()
    if (!name) {
      setNewPlaylistError('Give the playlist a name.')
      return
    }
    setNewPlaylistBusy(true)
    setNewPlaylistError(null)
    try {
      const saved = await window.tosho.saveLocalPlaylist({ name, kind: 'static', songs: [] })
      await refreshLocalPlaylists()
      setNewPlaylistDialog(false)
      setNewPlaylistName('')
      setNewPlaylistBusy(false)
      goTo({ kind: 'playlist', id: saved.id, local: true })
    } catch (reason) {
      setNewPlaylistError(reason instanceof Error ? reason.message : 'Could not create this playlist.')
      setNewPlaylistBusy(false)
    }
  }

  const newPlaylistMenuLeft = newPlaylistMenu
    ? Math.max(8, Math.min(newPlaylistMenu.x, window.innerWidth - 236))
    : 0
  const newPlaylistMenuTop = newPlaylistMenu
    ? Math.max(8, Math.min(newPlaylistMenu.y, window.innerHeight - 100))
    : 0

  function savePlaylistLayout(pins: string[], order: string[]): void {
    void onSettingsChange({ playlistPins: pins, playlistOrder: order })
  }

  function togglePlaylistPin(key: string): void {
    const visible = sidebarPlaylists.map((item) => item.key)
    if (playlistPins.includes(key)) {
      savePlaylistLayout(
        playlistPins.filter((item) => item !== key),
        visible
      )
      return
    }
    savePlaylistLayout([...playlistPins, key], [key, ...visible.filter((item) => item !== key)])
  }

  function playlistNeighbor(key: string, delta: -1 | 1): string | null {
    const index = sidebarPlaylists.findIndex((item) => item.key === key)
    if (index < 0) return null
    const entry = sidebarPlaylists[index]
    const neighbor = sidebarPlaylists[index + delta]
    if (!neighbor || neighbor.pinned !== entry.pinned) return null
    return neighbor.key
  }

  function movePlaylist(key: string, delta: -1 | 1): void {
    const neighborKey = playlistNeighbor(key, delta)
    if (!neighborKey) return
    const list = sidebarPlaylists.map((item) => item.key)
    const from = list.indexOf(key)
    const to = list.indexOf(neighborKey)
    list.splice(from, 1)
    list.splice(to, 0, key)
    savePlaylistLayout(playlistPins, list)
  }

  function handlePlaylistDragStart(event: React.DragEvent<HTMLDivElement>, key: string): void {
    setDraggingPlaylistKey(key)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', key)
    setPlaylistMenu(null)
  }

  function handlePlaylistDragOver(event: React.DragEvent<HTMLDivElement>, target: SidebarPlaylistEntry): void {
    if (!draggingPlaylistKey || draggingPlaylistKey === target.key) return
    const dragged = sidebarPlaylists.find((item) => item.key === draggingPlaylistKey)
    if (!dragged || dragged.pinned !== target.pinned) {
      setPlaylistDrop((current) => (current === null ? current : null))
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > rect.top + rect.height / 2
    setPlaylistDrop((current) =>
      current && current.key === target.key && current.after === after ? current : { key: target.key, after }
    )
  }

  function handlePlaylistDrop(event: React.DragEvent<HTMLDivElement>, targetKey: string): void {
    event.preventDefault()
    const sourceKey = draggingPlaylistKey
    const target = playlistDrop
    setDraggingPlaylistKey(null)
    setPlaylistDrop(null)
    if (!sourceKey || !target || sourceKey === targetKey) return
    const list = sidebarPlaylists.map((item) => item.key)
    const from = list.indexOf(sourceKey)
    if (from < 0) return
    const dragged = sidebarPlaylists[from]
    const targetEntry = sidebarPlaylists.find((item) => item.key === targetKey)
    if (!targetEntry || dragged.pinned !== targetEntry.pinned) return
    list.splice(from, 1)
    const to = list.indexOf(targetKey)
    if (to < 0) return
    list.splice(target.after ? to + 1 : to, 0, sourceKey)
    savePlaylistLayout(playlistPins, list)
  }

  function endPlaylistDrag(): void {
    setDraggingPlaylistKey(null)
    setPlaylistDrop(null)
  }

  function openPlaylistMenu(event: React.MouseEvent<HTMLDivElement>, key: string): void {
    event.preventDefault()
    setPlaylistMenu({ key, x: event.clientX, y: event.clientY })
  }

  function askDeletePlaylist(entry: SidebarPlaylistEntry): void {
    setPlaylistMenu(null)
    setPlaylistDeleteError(null)
    setPlaylistDeleteTarget(entry)
  }

  function showPlaylistNotice(message: string): void {
    setPlaylistNotice(message)
    window.setTimeout(() => {
      setPlaylistNotice((current) => (current === message ? null : current))
    }, 6000)
  }

  async function changePlaylistPicture(entry: SidebarPlaylistEntry): Promise<void> {
    setPlaylistMenu(null)
    try {
      if (entry.local) {
        const updated = await window.tosho.choosePlaylistCover(entry.id)
        if (updated) await refreshLocalPlaylists()
      } else {
        const updated = await window.tosho.chooseServerPlaylistCover(entry.id)
        if (updated) setServerCovers(updated)
      }
    } catch (reason) {
      showPlaylistNotice(reason instanceof Error ? reason.message : 'Could not save this picture.')
    }
  }

  async function removePlaylistPicture(entry: SidebarPlaylistEntry): Promise<void> {
    setPlaylistMenu(null)
    try {
      if (entry.local) {
        await window.tosho.clearPlaylistCover(entry.id)
        await refreshLocalPlaylists()
      } else {
        setServerCovers(await window.tosho.clearServerPlaylistCover(entry.id))
      }
    } catch (reason) {
      showPlaylistNotice(reason instanceof Error ? reason.message : 'Could not remove this picture.')
    }
  }

  async function confirmPlaylistDelete(): Promise<void> {
    const target = playlistDeleteTarget
    if (!target || playlistDeleting) return
    setPlaylistDeleting(true)
    setPlaylistDeleteError(null)
    try {
      if (target.local) await window.tosho.deleteLocalPlaylist(target.id)
      else await window.tosho.deleteServerPlaylist(target.id)
      await refreshLocalPlaylists()
      void refreshServerPlaylists()
      void refreshServerCovers()
      const pins = playlistPins.filter((item) => item !== target.key)
      const order = playlistOrder.filter((item) => item !== target.key)
      if (pins.length !== playlistPins.length || order.length !== playlistOrder.length) {
        savePlaylistLayout(pins, order)
      }
      if (view.kind === 'playlist' && view.local === target.local && view.id === target.id) {
        goTo({ kind: 'home' })
      }
      setPlaylistDeleteTarget(null)
    } catch (reason) {
      setPlaylistDeleteError(reason instanceof Error ? reason.message : 'Could not delete this playlist.')
    } finally {
      setPlaylistDeleting(false)
    }
  }

  const playlistMenuEntry = playlistMenu
    ? sidebarPlaylists.find((item) => item.key === playlistMenu.key)
    : undefined
  const playlistMenuLeft = playlistMenu ? Math.max(8, Math.min(playlistMenu.x, window.innerWidth - 236)) : 0
  const playlistMenuTop = playlistMenu ? Math.max(8, Math.min(playlistMenu.y, window.innerHeight - 270)) : 0

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 })
    if (view.kind === 'playlist') {
      document.querySelector('.playlist-nav-item.is-active')?.scrollIntoView({ block: 'nearest' })
    }
  }, [view])

  const activeNav = activeNavFor(view)
  const viewHasOwnBack =
    view.kind === 'album' ||
    view.kind === 'artist' ||
    view.kind === 'genre' ||
    view.kind === 'folder' ||
    view.kind === 'playlist' ||
    view.kind === 'podcast' ||
    view.kind === 'creator' ||
    view.kind === 'smart-editor' ||
    view.kind === 'settings' ||
    view.kind === 'legal'

  function navigate(next: View): void {
    setHistory((items) => [...items, view])
    setView(next)
  }

  function goTo(next: View): void {
    setHistory([])
    setView(next)
  }

  function goBack(): void {
    if (history.length === 0) return
    const previous = history[history.length - 1]
    setHistory(history.slice(0, -1))
    setView(previous)
  }

  function openAlbum(id: string): void {
    navigate({ kind: 'album', id })
  }

  function openArtist(id: string): void {
    navigate({ kind: 'artist', id })
  }

  function openGenre(name: string): void {
    navigate({ kind: 'genre', name })
  }

  function openPlaylist(id: string, local: boolean): void {
    navigate({ kind: 'playlist', id, local })
  }

  function phoneGo(next: View): void {
    setPhoneMoreOpen(false)
    if (next.kind === view.kind) return
    navigate(next)
  }

  function playPodcastEpisode(podcast: Podcast, episode: PodcastEpisode): void {
    const songId = `podcast-${episode.id}`
    if (player.currentSong?.id === songId) {
      player.toggle()
      return
    }
    player.startPodcastEpisode(podcast, episode)
  }

  async function handleSignOut(): Promise<void> {
    if (signingOut) return
    setSigningOut(true)
    await onLogout()
  }

  async function handleImported(playlist: LocalPlaylist): Promise<void> {
    setShowImport(false)
    await refreshLocalPlaylists()
    void refreshServerPlaylists()
    goTo({ kind: 'playlist', id: playlist.id, local: true })
  }

  async function handleSmartSaved(saved: LocalPlaylist): Promise<void> {
    await refreshLocalPlaylists()
    setSmartCelebration({ id: saved.id, at: Date.now() })
    goTo({ kind: 'playlist', id: saved.id, local: true })
  }

  async function handlePlaylistDeleted(): Promise<void> {
    await refreshLocalPlaylists()
    void refreshServerPlaylists()
    void refreshServerCovers()
    if (history.length > 0) goBack()
    else goTo({ kind: 'home' })
  }

  function handleTourFinish(accepted: boolean): void {
    setShowTour(false)
    const patch: SettingsPatch = { walkthroughDone: true }
    if (accepted) patch.consentAcceptedAt = new Date().toISOString()
    void onSettingsChange(patch)
  }

  function renderView() {
    switch (view.kind) {
      case 'home':
        return (
          <HomeView
            onOpenAlbum={openAlbum}
            onOpenArtist={openArtist}
            onOpenGenre={openGenre}
            onOpenTracks={() => goTo({ kind: 'tracks' })}
            onPlay={player.start}
            onToggle={player.toggle}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            showHat={settings.flavoredHat}
            mascotPattern={settings.catPattern}
            genreVersion={genreVersion}
          />
        )
      case 'search':
        return (
          <SearchView
            onPlay={player.start}
            onOpenAlbum={openAlbum}
            onOpenArtist={openArtist}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
          />
        )
      case 'favorites':
        return (
          <FavoritesView
            onOpenAlbum={openAlbum}
            onOpenArtist={openArtist}
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            enableRandomMix={settings.enableRandomMix}
          />
        )
      case 'albums':
        return <AlbumsView onOpenAlbum={openAlbum} />
      case 'tracks':
        return (
          <TracksView
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            enableRandomMix={settings.enableRandomMix}
          />
        )
      case 'artists':
        return <ArtistsView onOpenArtist={openArtist} />
      case 'genres':
        return <GenresView onOpenGenre={openGenre} genreVersion={genreVersion} />
      case 'folders':
        return (
          <FoldersView
            folderId={null}
            onOpenFolder={(id) => navigate({ kind: 'folder', id })}
            onBack={goBack}
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
          />
        )
      case 'folder':
        return (
          <FoldersView
            folderId={view.id}
            onOpenFolder={(id) => navigate({ kind: 'folder', id })}
            onBack={goBack}
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
          />
        )
      case 'radio':
        return (
          <RadioView
            onPlayStation={player.startRadio}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
          />
        )
      case 'podcasts':
        return (
          <PodcastsView
            podcasts={podcasts}
            loading={podcastsLoading}
            error={podcastsError}
            onRetry={() => void refreshPodcasts()}
            onOpenPodcast={(id) => navigate({ kind: 'podcast', id })}
            onOpenCreator={(id) => navigate({ kind: 'creator', id })}
            onChanged={refreshPodcasts}
          />
        )
      case 'podcast':
        return (
          <PodcastDetailView
            podcastId={view.id}
            podcasts={podcasts}
            loading={podcastsLoading}
            onBack={goBack}
            onOpenCreator={(id) => navigate({ kind: 'creator', id })}
            onChanged={refreshPodcasts}
            onPlayEpisode={playPodcastEpisode}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
          />
        )
      case 'creator':
        return (
          <CreatorDetailView
            creatorId={view.id}
            podcasts={podcasts}
            onBack={goBack}
            onOpenPodcast={(id) => navigate({ kind: 'podcast', id })}
            onOpenCreator={(id) => navigate({ kind: 'creator', id })}
          />
        )
      case 'album':
        return (
          <AlbumDetailView
            albumId={view.id}
            onBack={goBack}
            onOpenArtist={openArtist}
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            enableRandomMix={settings.enableRandomMix}
          />
        )
      case 'artist':
        return <ArtistDetailView artistId={view.id} onBack={goBack} onOpenAlbum={openAlbum} onPlay={player.start} />
      case 'genre':
        return (
          <GenreDetailView
            genre={view.name}
            onBack={goBack}
            onPlay={player.start}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            enableRandomMix={settings.enableRandomMix}
          />
        )
      case 'playlist':
        return (
          <PlaylistDetailView
            playlistId={view.id}
            local={view.local}
            localPlaylists={localPlaylists}
            onBack={goBack}
            onPlay={player.start}
            onEnqueue={player.enqueue}
            serverCover={view.local ? null : (serverCovers[view.id] ?? null)}
            onDeleted={() => void handlePlaylistDeleted()}
            onPlaylistsChanged={refreshPlaylistData}
            onEditSmart={(id) => navigate({ kind: 'smart-editor', id })}
            currentSongId={player.currentSong?.id ?? null}
            isPlaying={player.isPlaying}
            enableRandomMix={settings.enableRandomMix}
            cauldronEnabled={settings.flavoredCauldron}
            celebrationAt={smartCelebration?.id === view.id ? smartCelebration.at : null}
            genreVersion={genreVersion}
          />
        )
      case 'playlists':
        return (
          <PlaylistsView
            playlists={sidebarPlaylists}
            onOpen={openPlaylist}
            onNew={startNewEmptyPlaylist}
          />
        )
      case 'smart-editor':
        return (
          <SmartPlaylistEditorView
            playlistId={view.id}
            localPlaylists={localPlaylists}
            onBack={goBack}
            onSaved={(saved) => void handleSmartSaved(saved)}
            cauldronEnabled={settings.flavoredCauldron}
            genreVersion={genreVersion}
          />
        )
      case 'settings':
        return (
          <SettingsView
            settings={settings}
            onSave={onSettingsChange}
            onReplayWalkthrough={() => setShowTour(true)}
            onOpenLegal={() => navigate({ kind: 'legal' })}
            onDeleteLocalData={onDeleteLocalData}
            username={session.username}
            serverUrl={session.serverUrl}
            onSignOut={handleSignOut}
            signingOut={signingOut}
            onBack={goBack}
          />
        )
      case 'legal':
        return <LegalView onBack={goBack} />
    }
  }

  const downloadPercent = (() => {
    if (!install) return 0
    if (installDone) return install.title === 'Download cancelled' ? 0 : 100
    if (install.total <= 0) return 0
    const fraction =
      install.bytesTotal && install.bytesTotal > 0 ? Math.min(1, (install.bytesDone ?? 0) / install.bytesTotal) : 0
    return Math.round(Math.min(1, (install.done + fraction) / install.total) * 100)
  })()
  const downloadCancelled = install?.title === 'Download cancelled'

  return (
    <StatsProvider version={player.statsVersion} catPersonality={settings.catPersonality}>
      <SongMenuProvider
        player={player}
        localPlaylists={localPlaylists}
        serverPlaylists={serverPlaylists}
        onPlaylistsChanged={refreshPlaylistData}
        onOpenArtist={openArtist}
        onOpenAlbum={openAlbum}
      >
        <div
          className={`app-shell layout-${settings.playbarPosition}${sidePanel ? ' has-panel' : ''} progress-style-${settings.progressStyle} playbar-theme-${settings.playbarStyle} cat-pattern-${settings.catPattern}${settings.reduceMotion ? ' reduce-motion' : ''}${settings.highContrast ? ' high-contrast' : ''}${settings.screenReader && !isPhoneApp ? ' screen-reader-on' : ''}`}
        style={shellStyle}
      >
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {!isPhoneApp && (
          <div
            className="visually-hidden"
            aria-live={settings.screenReader ? 'polite' : 'off'}
            aria-atomic="true"
          >
            {liveText}
          </div>
        )}
        <aside className="sidebar">
          <div className="brand">
            <img className="brand-logo" src={logoUrl} alt="" draggable={false} />
            <span className="brand-name">tosho</span>
          </div>

          <div className="sidebar-scroll">
            <nav className="nav" aria-label="Library">
              {LIBRARY_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item${activeNav === item.id ? ' is-active' : ''}`}
                  onClick={() => goTo(item.view)}
                  aria-current={activeNav === item.id ? 'page' : undefined}
                >
                  <Icon name={item.icon} size={20} />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="playlists-head">
              <span className="sidebar-label">Playlists</span>
              <div className="playlists-head-actions">
                <button
                  type="button"
                  className="mini-btn"
                  onClick={openNewPlaylistMenu}
                  title="New playlist"
                  aria-label="New playlist"
                  aria-haspopup="menu"
                  aria-expanded={newPlaylistMenu !== null}
                >
                  <Icon name="plus" size={16} />
                </button>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setShowImport(true)}
                  title="Import playlists"
                  aria-label="Import playlists"
                >
                  <Icon name="import" size={16} />
                </button>
              </div>
            </div>

            <div className="playlist-nav">
              {sidebarPlaylists.length === 0 && (
                <p className="sidebar-empty">No playlists yet. Use + for a smart playlist.</p>
              )}
              {sidebarPlaylists.map((playlist) => {
                const isActive = view.kind === 'playlist' && view.local === playlist.local && view.id === playlist.id
                const isDrop = playlistDrop?.key === playlist.key
                return (
                  <div
                    key={playlist.key}
                    className={`playlist-nav-row${playlist.pinned ? ' is-pinned' : ''}${draggingPlaylistKey === playlist.key ? ' is-dragging' : ''}${isDrop ? (playlistDrop.after ? ' is-drop-after' : ' is-drop-before') : ''}`}
                    draggable
                    onDragStart={(event) => handlePlaylistDragStart(event, playlist.key)}
                    onDragOver={(event) => handlePlaylistDragOver(event, playlist)}
                    onDrop={(event) => handlePlaylistDrop(event, playlist.key)}
                    onDragEnd={endPlaylistDrag}
                    onContextMenu={(event) => openPlaylistMenu(event, playlist.key)}
                  >
                    <button
                      type="button"
                      className={`playlist-nav-item${isActive ? ' is-active' : ''}`}
                      onClick={() => openPlaylist(playlist.id, playlist.local)}
                      title={playlist.local ? playlist.name : `${playlist.name} (server playlist)`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {playlist.coverArt ? (
                        <img
                          className="playlist-nav-cover"
                          src={playlistCoverUrl(playlist.coverArt)}
                          alt=""
                          draggable={false}
                          width={28}
                          height={28}
                        />
                      ) : (
                        <Icon name={playlist.kind === 'smart' ? 'smart' : 'playlist'} size={16} />
                      )}
                      <span className="playlist-nav-name">{playlist.name}</span>
                      <span className="playlist-nav-count">{playlist.count}</span>
                    </button>
                    <button
                      type="button"
                      className={`playlist-pin-btn${playlist.pinned ? ' is-on' : ''}`}
                      onClick={() => togglePlaylistPin(playlist.key)}
                      aria-pressed={playlist.pinned}
                      aria-label={playlist.pinned ? `Unpin ${playlist.name} from top` : `Pin ${playlist.name} to top`}
                      title={playlist.pinned ? 'Unpin from top' : 'Pin to top'}
                    >
                      <Icon name="pin" size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="sidebar-footer">
            <button
              type="button"
              className={`nav-item sidebar-settings${activeNav === 'settings' ? ' is-active' : ''}`}
              onClick={() => navigate({ kind: 'settings' })}
            >
              <Icon name="settings" size={20} />
              <span>Settings</span>
            </button>
          </div>
        </aside>

        <main
          className="content"
          id="main-content"
          tabIndex={-1}
          ref={contentRef}
          onTouchStart={isPhoneApp ? onContentTouchStart : undefined}
          onTouchMove={isPhoneApp ? onContentTouchMove : undefined}
          onTouchEnd={isPhoneApp ? onContentTouchEnd : undefined}
          onTouchCancel={isPhoneApp ? onContentTouchEnd : undefined}
        >
          {isPhoneApp && history.length > 0 && !viewHasOwnBack && (
            <div className="phone-back-bar">
              <button type="button" className="back-btn" onClick={goBack}>
                <Icon name="back" size={17} />
                <span>Back</span>
              </button>
            </div>
          )}
          <div className="pull-indicator" style={{ height: pull }} aria-hidden={pull === 0}>
            <span>
              {refreshing ? 'Refreshing…' : pull >= 64 ? 'Release to refresh' : 'Pull down to refresh'}
            </span>
          </div>
          <div className="view-refresh" key={refreshTick}>
            <div className="view-stage" key={`${view.kind}:${'id' in view ? view.id : ''}:${'name' in view ? view.name : ''}`}>
              {renderView()}
            </div>
          </div>
        </main>

        {showQueue && (
          <QueuePanel player={player} onClose={() => setSidePanel(null)} onOpenArtist={openArtist} />
        )}

        {showLyrics && player.currentSong && (
          <LyricsPanel
            song={player.currentSong}
            currentTime={player.currentTime}
            duration={player.duration || player.currentSong.duration || 0}
            onSeek={player.seek}
            onClose={() => setSidePanel(null)}
          />
        )}

        <audio
          ref={player.audioRef}
          className="audio-engine"
          preload="auto"
          crossOrigin={isPhoneApp ? undefined : 'anonymous'}
          {...player.events}
        />
        {!(isPhoneApp && phoneMiniOpen) && (
        <PlayerBar
          player={player}
          settings={settings}
          onOpenArtist={openArtist}
          onOpenAlbum={openAlbum}
          onSettingsChange={onSettingsChange}
          queueOpen={showQueue}
          lyricsOpen={showLyrics}
          castActive={casting}
          onOpenCast={() => setShowCast(true)}
          onOpenMiniplayer={() => {
            if (isPhoneApp) setPhoneMiniOpen(Boolean(player.currentSong))
            else void window.tosho.openMiniplayer()
          }}
          onOpenQueue={() => setSidePanel((open) => (open === 'queue' ? null : 'queue'))}
          onOpenLyrics={() => setSidePanel((open) => (open === 'lyrics' ? null : 'lyrics'))}
          phone={isPhoneApp}
          onOpenNowPlaying={() => setNowPlayingOpen(true)}
        />
        )}

        {isPhoneApp && nowPlayingOpen && player.currentSong && (
          <NowPlayingCard
            player={player}
            settings={settings}
            onClose={() => setNowPlayingOpen(false)}
            onOpenQueue={() => {
              setNowPlayingOpen(false)
              setSidePanel((open) => (open === 'queue' ? null : 'queue'))
            }}
            onOpenArtist={(id) => {
              setNowPlayingOpen(false)
              openArtist(id)
            }}
            onOpenCast={() => setShowCast(true)}
          />
        )}

        {isPhoneApp && (
          <nav className="phone-tabbar" aria-label="Main">
            {PHONE_TABS.map((item) => {
              const isActive = activeNav === item.id && !phoneMoreOpen
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`phone-tab${isActive ? ' is-active' : ''}`}
                  onClick={() => {
                    setPhoneMoreOpen(false)
                    goTo(item.view)
                  }}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon name={item.icon} size={22} />
                  <span>{item.label}</span>
                </button>
              )
            })}
            <button
              ref={phoneMoreButtonRef}
              type="button"
              className={`phone-tab${phoneMoreOpen || !PHONE_TABS.some((item) => item.id === activeNav) ? ' is-active' : ''}`}
              onClick={() => setPhoneMoreOpen((open) => !open)}
              aria-expanded={phoneMoreOpen}
              aria-controls="phone-more-sheet"
            >
              <Icon name="sliders" size={22} />
              <span>More</span>
            </button>
          </nav>
        )}

        {isPhoneApp && phoneMoreOpen && (
          <div
            className="phone-more"
            id="phone-more-sheet"
            ref={phoneMoreRef}
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            onTouchStart={onMoreTouchStart}
            onTouchEnd={onMoreTouchEnd}
            onTouchCancel={() => {
              moreSwipeRef.current = null
            }}
          >
            <div className="phone-more-head">
              <h2>Browse</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPhoneMoreOpen(false)}
                aria-label="Close menu"
                title="Close"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="phone-more-scroll">
              <p className="phone-more-label">Library</p>
              <div className="phone-more-list">
                {PHONE_MORE_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`phone-more-item${activeNav === item.id ? ' is-active' : ''}`}
                    onClick={() => phoneGo(item.view)}
                  >
                    <Icon name={item.icon} size={20} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="phone-more-title">
                <p className="phone-more-label">Playlists</p>
                <div className="playlists-head-actions">
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => {
                      setPhoneMoreOpen(false)
                      startNewEmptyPlaylist()
                    }}
                    title="New playlist"
                    aria-label="New playlist"
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
              </div>
              <div className="phone-more-list">
                {sidebarPlaylists.length === 0 && (
                  <p className="phone-more-empty">No playlists yet. Tap + to make one.</p>
                )}
                {sidebarPlaylists.map((playlist) => {
                  const isActive =
                    view.kind === 'playlist' && view.local === playlist.local && view.id === playlist.id
                  return (
                    <button
                      key={playlist.key}
                      type="button"
                      className={`phone-more-item${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        setPhoneMoreOpen(false)
                        openPlaylist(playlist.id, playlist.local)
                      }}
                    >
                      {playlist.coverArt ? (
                        <img
                          className="phone-more-cover"
                          src={playlistCoverUrl(playlist.coverArt)}
                          alt=""
                          draggable={false}
                          width={28}
                          height={28}
                        />
                      ) : (
                        <span className="phone-more-cover phone-more-cover-fallback">
                          <Icon name={playlist.kind === 'smart' ? 'smart' : 'playlist'} size={16} />
                        </span>
                      )}
                      <span className="phone-more-name">{playlist.name}</span>
                      <span className="phone-more-count">{playlist.count}</span>
                    </button>
                  )
                })}
              </div>

              <p className="phone-more-label">App</p>
              <div className="phone-more-list">
                <button
                  type="button"
                  className="phone-more-item"
                  onClick={() => phoneGo({ kind: 'smart-editor', id: null })}
                >
                  <Icon name="smart" size={20} />
                  <span>New smart playlist</span>
                </button>
                <button type="button" className="phone-more-item" onClick={() => phoneGo({ kind: 'settings' })}>
                  <Icon name="settings" size={20} />
                  <span>Settings</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {isPhoneApp && phoneMiniOpen && player.currentSong && (
          <PhoneMiniPlayer
            player={player}
            onExpand={() => setPhoneMiniOpen(false)}
            onClose={() => setPhoneMiniOpen(false)}
          />
        )}

        {player.gemNotice && (
          <div className="gem-toast" role="status" aria-live="polite">
            <span className="gem-toast-icon" aria-hidden="true">
              ✦
            </span>
            <div className="gem-toast-text">
              <strong>Auto DJ thinks you'll like this hidden gem</strong>
              <span>
                {player.gemNotice.title} · {player.gemNotice.artist}
              </span>
            </div>
            <button
              type="button"
              className="icon-btn gem-toast-close"
              onClick={player.dismissGemNotice}
              aria-label="Dismiss"
              title="Dismiss"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        {install && (
          <div className="download-toast" role="status" aria-live="polite">
            <div className="download-toast-head">
              <span className="download-toast-icon" aria-hidden="true">
                <Icon name={installDone ? (downloadCancelled ? 'close' : 'check') : 'download'} size={16} />
              </span>
              <div className="download-toast-text">
                <strong>
                  {installDone
                    ? downloadCancelled
                      ? 'Download cancelled'
                      : 'Download complete'
                    : install.total > 1
                      ? `Downloading track ${Math.min(install.done + 1, install.total)} of ${install.total}`
                      : 'Downloading song'}
                </strong>
                <span>{install.title || `${install.total} tracks saved`}</span>
              </div>
              {!installDone ? (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => void window.tosho.cancelInstall()}
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  className="icon-btn download-toast-close"
                  aria-label="Dismiss download message"
                  onClick={() => setInstall(null)}
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </div>
            <div
              className="download-toast-track"
              role="progressbar"
              aria-label="Download progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={downloadPercent}
            >
              <span className="download-toast-fill" style={{ width: `${downloadPercent}%` }} />
            </div>
            <span className="download-toast-percent">
              {downloadPercent}%{!installDone && install.total > 0 ? ` · ${install.done} of ${install.total} done` : ''}
            </span>
          </div>
        )}

        {playlistNotice && (
          <div className="gem-toast" role="status" aria-live="polite">
            <span className="gem-toast-icon" aria-hidden="true">
              !
            </span>
            <div className="gem-toast-text">
              <strong>Playlist picture</strong>
              <span>{playlistNotice}</span>
            </div>
            <button
              type="button"
              className="icon-btn gem-toast-close"
              onClick={() => setPlaylistNotice(null)}
              aria-label="Dismiss"
              title="Dismiss"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        {playlistMenu && playlistMenuEntry && (
          <div
            className="song-menu playlist-menu"
            role="menu"
            aria-label={`Organize ${playlistMenuEntry.name}`}
            ref={playlistMenuRef}
            style={{ left: playlistMenuLeft, top: playlistMenuTop }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              onClick={() => {
                togglePlaylistPin(playlistMenuEntry.key)
                setPlaylistMenu(null)
              }}
            >
              {playlistMenuEntry.pinned ? 'Unpin from top' : 'Pin to top'}
            </button>
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={!playlistNeighbor(playlistMenuEntry.key, -1)}
              onClick={() => {
                movePlaylist(playlistMenuEntry.key, -1)
                setPlaylistMenu(null)
              }}
            >
              Move up
            </button>
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              disabled={!playlistNeighbor(playlistMenuEntry.key, 1)}
              onClick={() => {
                movePlaylist(playlistMenuEntry.key, 1)
                setPlaylistMenu(null)
              }}
            >
              Move down
            </button>
            <div className="song-menu-sep" role="separator" />
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              onClick={() => void changePlaylistPicture(playlistMenuEntry)}
            >
              {playlistMenuEntry.coverArt ? 'Change picture…' : 'Set picture…'}
            </button>
            {playlistMenuEntry.coverArt && (
              <button
                type="button"
                role="menuitem"
                className="song-menu-item"
                onClick={() => void removePlaylistPicture(playlistMenuEntry)}
              >
                Remove picture
              </button>
            )}
            <div className="song-menu-sep" role="separator" />
            <button
              type="button"
              role="menuitem"
              className="song-menu-item playlist-menu-danger"
              onClick={() => askDeletePlaylist(playlistMenuEntry)}
            >
              Delete playlist
            </button>
            <p className="playlist-menu-hint">Drag a playlist to change its order.</p>
          </div>
        )}

        {newPlaylistMenu && (
          <div
            className="song-menu playlist-menu"
            role="menu"
            aria-label="New playlist"
            ref={newPlaylistMenuRef}
            style={{ left: newPlaylistMenuLeft, top: newPlaylistMenuTop }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              onClick={startNewEmptyPlaylist}
            >
              New empty playlist
            </button>
            <button
              type="button"
              role="menuitem"
              className="song-menu-item"
              onClick={() => {
                setNewPlaylistMenu(null)
                navigate({ kind: 'smart-editor', id: null })
              }}
            >
              New smart playlist
            </button>
          </div>
        )}

        {newPlaylistDialog && (
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeNewPlaylistDialog()
            }}
          >
            <form
              className="modal confirm-modal new-playlist-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="new-playlist-title"
              onSubmit={(event) => {
                event.preventDefault()
                void createEmptyPlaylist()
              }}
            >
              <h2 id="new-playlist-title">New playlist</h2>
              <p className="confirm-message">
                Give your new playlist a name. To add songs later, right-click a song and choose Add to playlist.
              </p>
              <div className="field">
                <label htmlFor="new-playlist-name">Playlist name</label>
                <input
                  id="new-playlist-name"
                  ref={newPlaylistInputRef}
                  type="text"
                  placeholder="My playlist"
                  value={newPlaylistName}
                  maxLength={80}
                  disabled={newPlaylistBusy}
                  onChange={(event) => setNewPlaylistName(event.target.value)}
                />
              </div>
              {newPlaylistError && (
                <p className="form-error" role="alert">
                  <Icon name="alert" size={17} />
                  <span>{newPlaylistError}</span>
                </p>
              )}
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={closeNewPlaylistDialog}
                  disabled={newPlaylistBusy}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={newPlaylistBusy}>
                  {newPlaylistBusy ? 'Creating…' : 'Create playlist'}
                </button>
              </div>
            </form>
          </div>
        )}

        {playlistDeleteTarget && (
          <ConfirmDialog
            title="Delete this playlist?"
            message={
              playlistDeleteError
                ? playlistDeleteError
                : playlistDeleteTarget.local
                  ? `Delete "${playlistDeleteTarget.name}" from ${isPhoneApp ? 'this iPhone' : 'this computer'}? This cannot be undone.`
                  : `Delete "${playlistDeleteTarget.name}" on your Navidrome server? This cannot be undone.`
            }
            confirmLabel="Delete playlist"
            busy={playlistDeleting}
            busyLabel="Deleting…"
            onConfirm={() => void confirmPlaylistDelete()}
            onCancel={() => {
              if (playlistDeleting) return
              setPlaylistDeleteTarget(null)
              setPlaylistDeleteError(null)
            }}
          />
        )}

        {showImport && !isPhoneApp && (
          <ImportModal
            onClose={() => setShowImport(false)}
            onImported={(playlist) => void handleImported(playlist)}
          />
        )}

        {showCast && (
          <CastDialog
            info={cast}
            onInfo={setCast}
            onClose={() => setShowCast(false)}
            phone={isPhoneApp}
            songTitle={player.currentSong?.title}
            songArtist={player.currentSong?.artist}
            isPlaying={player.isPlaying}
          />
        )}

        {!isPhoneApp && showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}

        {showTour && <Onboarding onFinish={handleTourFinish} />}
        </div>
      </SongMenuProvider>
    </StatsProvider>
  )
}
