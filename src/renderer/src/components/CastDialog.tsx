import { useEffect, useRef, useState } from 'react'
import type { CastConnectInfo, CastDevice, CastInfo, CastOutputKind } from '../../../shared/types'
import { Icon } from './Icon'
import type { IconName } from './Icon'

interface CastDialogProps {
  info: CastInfo | null
  onInfo: (info: CastInfo) => void
  onClose: () => void
  phone?: boolean
  songTitle?: string
  songArtist?: string
  isPlaying?: boolean
}

const OUTPUT_LABEL: Record<CastOutputKind, string> = {
  computer: 'Windows audio',
  speaker: 'Speaker',
  headphones: 'Headphones',
  bluetooth: 'Bluetooth',
  airplay: 'AirPlay',
  carplay: 'CarPlay',
  other: 'Audio'
}

function outputIcon(kind: CastOutputKind, phone?: boolean): IconName {
  if (kind === 'airplay') return 'cast'
  if (kind === 'bluetooth' || kind === 'headphones') return 'headphones'
  if (kind === 'speaker') return 'speaker'
  return phone ? 'phone' : 'computer'
}

export function CastDialog({ info, onInfo, onClose, phone, songTitle, songArtist, isPlaying }: CastDialogProps) {
  const [connectInfo, setConnectInfo] = useState<CastConnectInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const pageActive = Boolean(info?.page)
  const urls = pageActive ? (info?.urls ?? []) : []

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  useEffect(() => {
    let alive = true
    const load = (): void => {
      window.tosho
        .getCastConnectInfo()
        .then((next) => {
          if (!alive) return
          setConnectInfo(next)
          setLoading(false)
        })
        .catch(() => {
          if (alive) setLoading(false)
        })
      window.tosho
        .getCastInfo()
        .then((next) => {
          if (alive) onInfo(next)
        })
        .catch(() => undefined)
    }
    load()
    const timer = window.setInterval(load, 1500)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [onInfo])

  const output = connectInfo?.output ?? {
    name: phone ? 'This iPhone' : 'This computer',
    kind: (phone ? 'speaker' : 'computer') as CastOutputKind
  }
  const kindLabel = OUTPUT_LABEL[output.kind] ?? 'Audio'
  const sourceLabel = phone ? `${kindLabel} · This iPhone` : kindLabel
  const devices = connectInfo?.devices ?? []
  const active = connectInfo?.active ?? info?.device ?? null

  async function pick(device: CastDevice): Promise<void> {
    if (busy) return
    setError(null)
    const isActive = active?.id === device.id
    setBusy(device.id)
    try {
      if (isActive) {
        onInfo(await window.tosho.disconnectCastDevice())
      } else {
        onInfo(await window.tosho.connectCastDevice(device))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not connect to this TV.')
    } finally {
      setBusy(null)
    }
  }

  async function stopCasting(): Promise<void> {
    if (busy) return
    setError(null)
    setBusy('stop')
    try {
      onInfo(await window.tosho.disconnectCastDevice())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not stop casting.')
    } finally {
      setBusy(null)
    }
  }

  async function openBluetooth(): Promise<void> {
    setError(null)
    try {
      await window.tosho.openAudioSettings()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open the audio device list.')
    }
  }

  async function togglePage(): Promise<void> {
    if (busy) return
    setError(null)
    setBusy('page')
    try {
      if (pageActive) onInfo(await window.tosho.stopCast())
      else onInfo(await window.tosho.startCast())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open the TV web page.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      className="modal-backdrop confirm-backdrop connect-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal cast-modal connect-modal" role="dialog" aria-modal="true" aria-labelledby="connect-title">
        <div className="connect-head">
          <h2 id="connect-title">Connect</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close connect"
            title="Close"
          >
            <Icon name="close" size={19} />
          </button>
        </div>

        <div className="connect-current">
          <span className="connect-icon" aria-hidden="true">
            <Icon name={outputIcon(output.kind, phone)} size={28} />
          </span>
          <div className="connect-current-text">
            <strong>{output.name}</strong>
            <span className="connect-kind">
              <Icon name={output.kind === 'bluetooth' ? 'bluetooth' : phone ? 'phone' : 'computer'} size={13} />
              <span>{sourceLabel}</span>
            </span>
            {songTitle && (
              <span className="connect-song">
                {songTitle}
                {songArtist ? ` – ${songArtist}` : ''}
                {isPlaying === false ? ' (paused)' : ''}
              </span>
            )}
          </div>
        </div>

        {active && (
          <button
            type="button"
            className="connect-stop"
            onClick={() => void stopCasting()}
            disabled={busy !== null}
          >
            <Icon name={busy === 'stop' ? 'spinner' : 'close'} size={15} className={busy === 'stop' ? 'icon-spin' : undefined} />
            <span>{busy === 'stop' ? 'Stopping…' : `Stop casting to ${active.name}`}</span>
          </button>
        )}

        <p className="connect-section">Nearby TVs and speakers</p>
        <div className="connect-list" role="list">
          {devices.map((device) => {
            const isActive = active?.id === device.id
            const isBusy = busy === device.id
            return (
              <button
                key={device.id}
                type="button"
                role="listitem"
                className={`connect-device${isActive ? ' is-active' : ''}`}
                onClick={() => void pick(device)}
                disabled={busy !== null}
                aria-label={isActive ? `${device.name}. Connected. Stop casting.` : `Connect to ${device.name}`}
              >
                <span className="connect-icon" aria-hidden="true">
                  <Icon name={device.kind === 'speaker' ? 'speaker' : 'tv'} size={22} />
                </span>
                <span className="connect-device-text">
                  <strong>{device.name}</strong>
                  <span>
                    <Icon name="cast" size={13} />
                    <span>{device.model || 'Google Cast'}</span>
                  </span>
                </span>
                {isBusy ? (
                  <Icon name="spinner" size={18} className="icon-spin" />
                ) : isActive ? (
                  <span className="connect-check" aria-hidden="true">
                    <Icon name="check" size={18} />
                  </span>
                ) : null}
              </button>
            )
          })}
          {devices.length === 0 && (
            <p className="connect-empty">
              {loading
                ? 'Looking for TVs on your Wi-Fi…'
                : 'No Google Cast TVs found. Keep the TV on and connect it to the same Wi-Fi network.'}
            </p>
          )}
        </div>

        {error && (
          <div className="form-error connect-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{error}</span>
          </div>
        )}

        {urls.length > 0 && (
          <div className="connect-page">
            <p className="cast-label">Open this address in the browser on your TV:</p>
            <div className="cast-urls">
              {urls.map((url, index) => (
                <input
                  key={url}
                  className="cast-url"
                  readOnly
                  value={url}
                  aria-label={`TV web address ${index + 1}`}
                  onFocus={(event) => event.currentTarget.select()}
                />
              ))}
            </div>
            <p className="setting-hint">
              On the TV, tap the page once to allow sound. Keep tosho open.
            </p>
          </div>
        )}

        <div className="connect-actions">
          <button type="button" className="connect-action" onClick={() => void openBluetooth()}>
            <Icon name="bluetooth" size={22} />
            <span>{phone ? 'Bluetooth & AirPlay' : 'Bluetooth & audio'}</span>
          </button>
          {!phone && (
            <button
              type="button"
              className={`connect-action${pageActive ? ' is-on' : ''}`}
              onClick={() => void togglePage()}
              disabled={busy !== null}
            >
              <Icon name={busy === 'page' ? 'spinner' : 'tv'} size={22} className={busy === 'page' ? 'icon-spin' : undefined} />
              <span>{pageActive ? 'Close TV web page' : 'TV web page'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
