import { useEffect, useRef, useState } from 'react'
import type { InstallProgress, Song } from '../../../shared/types'
import { getInstalledIds, loadInstalled, subscribeInstalled } from '../installed'
import { Icon } from './Icon'

interface InstallButtonProps {
  songs: Song[]
  label?: string
  className?: string
}

export function InstallButton({ songs, label = 'Install', className }: InstallButtonProps) {
  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const [busy, setBusy] = useState(false)
  const [busyMode, setBusyMode] = useState<'install' | 'uninstall' | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [progress, setProgress] = useState<InstallProgress | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)
  const [installedIds, setInstalledIds] = useState<Set<string>>(() => getInstalledIds())
  const busyRef = useRef(false)

  useEffect(() => {
    let alive = true
    const update = (): void => {
      if (alive) setInstalledIds(getInstalledIds())
    }
    const unsubscribe = subscribeInstalled(update)
    void loadInstalled()
      .then(update)
      .catch(() => undefined)
    update()
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    return window.tosho.onInstallProgress((next) => {
      if (busyRef.current) setProgress(next)
    })
  }, [])

  const missing = songs.filter((song) => !installedIds.has(song.id) && !song.streamUrl)
  const allInstalled = songs.length > 0 && missing.length === 0

  const wasAllInstalledRef = useRef(allInstalled)
  useEffect(() => {
    if (wasAllInstalledRef.current && !allInstalled) {
      setMessage(null)
      setIsError(false)
    }
    wasAllInstalledRef.current = allInstalled
  }, [allInstalled])

  async function handleInstall(): Promise<void> {
    if (busy || missing.length === 0) return
    const targets = missing
    busyRef.current = true
    setBusy(true)
    setBusyMode('install')
    setCancelling(false)
    setMessage(null)
    setIsError(false)
    setProgress({ done: 0, total: targets.length, title: targets[0]?.title ?? '' })
    try {
      const result = await window.tosho.installSongs(targets)
      if (result.cancelled) {
        setIsError(false)
        setMessage('Install cancelled. Partial files were removed.')
      } else {
        if (result.installed.length > 0) {
          window.dispatchEvent(new Event('tosho:installed-changed'))
        }
        const parts = [
          isPhoneApp
            ? `Installed ${result.installed.length} of ${targets.length} on this iPhone`
            : `Installed ${result.installed.length} of ${targets.length} to ${result.folder}`
        ]
        if (result.failed.length > 0) {
          parts.push(`First error: ${result.failed[0].title} — ${result.failed[0].error}`)
          setIsError(true)
        }
        setMessage(parts.join(' · '))
      }
    } catch (reason) {
      setIsError(true)
      setMessage(reason instanceof Error ? reason.message : 'Could not install these tracks.')
    } finally {
      busyRef.current = false
      setBusy(false)
      setBusyMode(null)
      setCancelling(false)
      setProgress(null)
    }
  }

  async function handleUninstall(): Promise<void> {
    if (busy || songs.length === 0) return
    busyRef.current = true
    setBusy(true)
    setBusyMode('uninstall')
    setMessage(null)
    setIsError(false)
    try {
      const removed = await window.tosho.uninstallSongs(songs.map((song) => song.id))
      if (removed.length > 0) window.dispatchEvent(new Event('tosho:installed-changed'))
      setMessage(
        `Uninstalled ${removed.length} ${removed.length === 1 ? 'track' : 'tracks'} ${isPhoneApp ? 'from this iPhone' : 'from your computer'}`
      )
    } catch (reason) {
      setIsError(true)
      setMessage(reason instanceof Error ? reason.message : 'Could not uninstall these tracks.')
    } finally {
      busyRef.current = false
      setBusy(false)
      setBusyMode(null)
    }
  }

  async function handleCancel(): Promise<void> {
    if (!busy || cancelling) return
    setCancelling(true)
    try {
      await window.tosho.cancelInstall()
    } catch {
      setCancelling(false)
    }
  }

  const fraction =
    progress && progress.bytesTotal && progress.bytesTotal > 0
      ? Math.min(1, (progress.bytesDone ?? 0) / progress.bytesTotal)
      : 0
  const percent =
    progress && progress.total > 0
      ? Math.round(Math.min(1, (progress.done + (progress.done >= progress.total ? 0 : fraction)) / progress.total) * 100)
      : 0

  const idleLabel = isPhoneApp ? (label.toLowerCase().includes('album') ? 'Download album' : 'Download') : label

  return (
    <div className="install-wrap">
      <div className="install-actions">
        {allInstalled ? (
          <button
            type="button"
            className={`btn-ghost${className ? ` ${className}` : ''}`}
            onClick={() => void handleUninstall()}
            disabled={busy}
            title={isPhoneApp ? 'Remove these tracks from this iPhone' : 'Remove these tracks from your computer'}
          >
            <Icon name={busy ? 'spinner' : 'trash'} size={17} className={busy ? 'icon-spin' : undefined} />
            <span>{busy ? 'Removing…' : isPhoneApp ? 'Remove downloads' : 'Uninstall'}</span>
          </button>
        ) : (
          <button
            type="button"
            className={`btn-ghost${className ? ` ${className}` : ''}`}
            onClick={() => void handleInstall()}
            disabled={busy || missing.length === 0}
            title={isPhoneApp ? 'Save these tracks to this iPhone' : 'Save these tracks to your computer'}
          >
            <Icon name={busy ? 'spinner' : 'download'} size={17} className={busy ? 'icon-spin' : undefined} />
            <span>{busy ? 'Downloading…' : idleLabel}</span>
          </button>
        )}
        {busy && busyMode === 'install' && (
          <button type="button" className="btn-ghost btn-small install-cancel" onClick={() => void handleCancel()} disabled={cancelling}>
            <Icon name="close" size={15} />
            <span>{cancelling ? 'Cancelling…' : 'Cancel'}</span>
          </button>
        )}
      </div>
      {busy && busyMode === 'install' && progress && (
        <div className="install-progress" role="status" aria-live="polite">
          <div className="install-progress-track">
            <div className="install-progress-fill" style={{ width: `${percent}%` }} />
          </div>
          <span className="install-progress-label">
            {Math.min(progress.done, progress.total)} of {progress.total} · {percent}%
            {progress.title ? ` · ${progress.title}` : ''}
          </span>
        </div>
      )}
      {message && (
        <span className={`install-msg${isError ? ' is-error' : ''}`} role="status">
          {message}
        </span>
      )}
    </div>
  )
}
