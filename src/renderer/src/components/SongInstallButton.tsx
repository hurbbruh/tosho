import { useEffect, useRef, useState } from 'react'
import type { InstallProgress, Song } from '../../../shared/types'
import { isSongInstalled, loadInstalled, subscribeInstalled } from '../installed'
import { Icon } from './Icon'

interface SongInstallButtonProps {
  song: Song
}

type Phase = 'idle' | 'busy' | 'done' | 'error'

export function SongInstallButton({ song }: SongInstallButtonProps) {
  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [percent, setPercent] = useState<number | null>(null)
  const [installed, setInstalled] = useState(() => isSongInstalled(song.id))
  const [mode, setMode] = useState<'install' | 'uninstall'>('install')
  const resetTimer = useRef<number | null>(null)
  const busyRef = useRef(false)

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
    }
  }, [])

  useEffect(() => {
    setPhase('idle')
    setError(null)
    setPercent(null)
    busyRef.current = false
  }, [song.id])

  useEffect(() => {
    let alive = true
    const update = (): void => {
      if (alive) setInstalled(isSongInstalled(song.id))
    }
    const unsubscribe = subscribeInstalled(update)
    update()
    void loadInstalled().then(update)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [song.id])

  useEffect(() => {
    return window.tosho.onInstallProgress((progress: InstallProgress) => {
      if (!busyRef.current) return
      if (progress.songId !== song.id) return
      if (progress.bytesTotal && progress.bytesTotal > 0) {
        setPercent(Math.min(100, Math.round(((progress.bytesDone ?? 0) / progress.bytesTotal) * 100)))
      } else if (progress.total > 0) {
        setPercent(Math.round((Math.min(progress.done, progress.total) / progress.total) * 100))
      }
    })
  }, [song.id])

  async function handleInstall(): Promise<void> {
    if (phase === 'busy' || song.streamUrl) return
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
    busyRef.current = true
    setMode('install')
    setPhase('busy')
    setError(null)
    setPercent(0)
    try {
      const result = await window.tosho.installSongs([song])
      busyRef.current = false
      if (result.cancelled || result.installed.length === 0) {
        setPercent(null)
        setPhase('error')
        setError(result.cancelled ? 'Install was cancelled.' : (result.failed[0]?.error ?? 'Download failed.'))
      } else {
        setPercent(100)
        setPhase('done')
        window.dispatchEvent(new Event('tosho:installed-changed'))
        resetTimer.current = window.setTimeout(() => {
          setPhase('idle')
          setPercent(null)
        }, 2200)
      }
    } catch (reason) {
      busyRef.current = false
      setPercent(null)
      setPhase('error')
      setError(reason instanceof Error ? reason.message : 'Could not download this song.')
      resetTimer.current = window.setTimeout(() => setPhase('idle'), 4000)
    }
  }

  async function handleUninstall(): Promise<void> {
    if (phase === 'busy' || song.streamUrl) return
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
    busyRef.current = true
    setMode('uninstall')
    setPhase('busy')
    setError(null)
    try {
      await window.tosho.uninstallSongs([song.id])
      busyRef.current = false
      window.dispatchEvent(new Event('tosho:installed-changed'))
      setPhase('idle')
    } catch (reason) {
      busyRef.current = false
      setPhase('error')
      setError(reason instanceof Error ? reason.message : 'Could not uninstall this song.')
      resetTimer.current = window.setTimeout(() => setPhase('idle'), 4000)
    }
  }

  if (song.streamUrl) return null

  if (isPhoneApp) {
    if (!installed) return null
    return (
      <span className="row-downloaded" aria-label={`${song.title} is downloaded`} title={`${song.title} is downloaded`}>
        <Icon name="check" size={15} />
      </span>
    )
  }

  const showInstalled = installed && phase === 'idle'
  const label =
    phase === 'busy'
      ? mode === 'uninstall'
        ? `Uninstalling ${song.title}…`
        : `Downloading ${song.title}${percent !== null ? `… ${percent}%` : '…'}`
      : phase === 'done'
        ? `${song.title} downloaded`
        : phase === 'error'
          ? (error ?? `Could not download ${song.title}`)
          : showInstalled
            ? `Uninstall ${song.title} ${isPhoneApp ? 'from this iPhone' : 'from your computer'}`
            : `Download ${song.title}`

  return (
    <span className="row-download-wrap">
      <button
        type="button"
        className={`row-download is-${phase}${showInstalled ? ' is-installed' : ''}${
          phase === 'busy' && mode === 'uninstall' ? ' is-removing' : ''
        }`}
        onClick={() => void (installed ? handleUninstall() : handleInstall())}
        disabled={phase === 'busy'}
        aria-label={label}
        title={label}
      >
        <Icon
          name={
            phase === 'busy'
              ? 'spinner'
              : phase === 'error'
                ? 'alert'
                : phase === 'done'
                  ? 'check'
                  : installed
                    ? 'check'
                    : 'download'
          }
          size={16}
          className={phase === 'busy' ? 'icon-spin' : undefined}
        />
      </button>
      {phase === 'busy' && mode === 'install' && (
        <span
          className="row-download-bar"
          role="progressbar"
          aria-label={`Download progress for ${song.title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? 0}
        >
          <span className="row-download-bar-fill" style={{ width: `${percent ?? 0}%` }} />
        </span>
      )}
    </span>
  )
}
