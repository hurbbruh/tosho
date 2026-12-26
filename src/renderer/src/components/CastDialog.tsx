import { useEffect, useRef, useState } from 'react'
import type { CastInfo } from '../../../shared/types'
import { Icon } from './Icon'

interface CastDialogProps {
  info: CastInfo | null
  onInfo: (info: CastInfo) => void
  onClose: () => void
  phone?: boolean
}

export function CastDialog({ info, onInfo, onClose, phone }: CastDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const running = Boolean(info?.running)
  const airplay = Boolean(info?.airplay) || Boolean(phone && !info)

  function close(): void {
    if (airplay && running) void window.tosho.stopCast().catch(() => undefined)
    onClose()
  }

  const closeRefFn = useRef(close)
  closeRefFn.current = close

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeRefFn.current()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  useEffect(() => {
    let alive = true
    window.tosho
      .getCastInfo()
      .then((next) => {
        if (alive) onInfo(next)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [onInfo])

  async function start(): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      onInfo(await window.tosho.startCast())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start casting.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="modal cast-modal" role="dialog" aria-modal="true" aria-labelledby="cast-title">
        <div className="modal-head">
          <div>
            <p className="eyebrow">Connect to a device</p>
            <h2 id="cast-title">{airplay ? 'Play with AirPlay' : 'Play on a TV or another device'}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label="Close connect to a device"
            title="Close"
          >
            <Icon name="close" size={19} />
          </button>
        </div>

        {airplay ? (
          <p className="confirm-message">
            AirPlay sends the music to an Apple TV, HomePod or AirPlay speaker on the same Wi-Fi
            network. The device plays the sound and the iPhone controls it. Bluetooth speakers use
            the iPhone Bluetooth settings instead.
          </p>
        ) : (
          <p className="confirm-message">
            tosho shows a big TV view with album art, title, progress and controls, and the other device
            plays the sound. The device must be on the same Wi-Fi network. Bluetooth speakers and TVs use
            your computer's own Bluetooth sound output; pair them in the system sound settings.
          </p>
        )}

        {error && (
          <div className="form-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{error}</span>
          </div>
        )}

        {airplay ? (
          <>
            {running && (
              <div className="cast-status" role="status">
                <span className="cast-dot" aria-hidden="true" />
                <span>AirPlay is ready. Pick a TV or speaker from the AirPlay panel.</span>
              </div>
            )}
            <p className="setting-hint">
              Open the AirPlay list, pick your device, then tap Done. While another device plays the
              sound, keep tosho open.
            </p>
            <div className="cast-actions">
              <button type="button" className="btn-ghost" onClick={close}>
                Done
              </button>
              <button type="button" className="btn-primary" onClick={() => void start()} disabled={busy}>
                <Icon name="cast" size={18} />
                <span>{busy ? 'Opening…' : 'Open AirPlay devices'}</span>
              </button>
            </div>
          </>
        ) : running ? (
          <>
            <div className="cast-status" role="status">
              <span className="cast-dot" aria-hidden="true" />
              <span>Casting is on. Your computer is muted while the device plays the sound.</span>
            </div>
            <p className="cast-label">Open this address in the browser on your TV, phone or tablet:</p>
            <div className="cast-urls">
              {(info?.urls ?? []).map((url, index) => (
                <input
                  key={url}
                  className="cast-url"
                  readOnly
                  value={url}
                  aria-label={`Casting address ${index + 1}`}
                  onFocus={(event) => event.currentTarget.select()}
                />
              ))}
            </div>
            <p className="setting-hint">
              On the device, tap the page once to allow sound. Use the device controls or the tosho
              player bar. Keep tosho open.
            </p>
            <div className="cast-actions">
              <button type="button" className="btn-ghost" onClick={() => void stopCast()} disabled={busy}>
                {busy ? 'Stopping…' : 'Stop casting'}
              </button>
              <button type="button" className="btn-primary" onClick={close}>
                Done
              </button>
            </div>
          </>
        ) : (
          <div className="cast-actions">
            <button type="button" className="btn-ghost" onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={() => void start()} disabled={busy}>
              <Icon name="cast" size={18} />
              <span>{busy ? 'Starting…' : 'Start casting'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )

  async function stopCast(): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      onInfo(await window.tosho.stopCast())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not stop casting.')
    } finally {
      setBusy(false)
    }
  }
}
