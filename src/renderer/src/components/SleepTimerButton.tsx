import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PlayerState, SleepOption } from '../usePlayer'
import { Icon } from './Icon'

interface SleepTimerButtonProps {
  player: PlayerState
  disabled?: boolean
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

export function SleepTimerButton({ player, disabled = false }: SleepTimerButtonProps) {
  const [open, setOpen] = useState(false)
  const active = player.sleepRemaining !== null || player.sleepAtTrackEnd

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const wasActive = useRef(active)
  useEffect(() => {
    if (wasActive.current && !active) setOpen(false)
    wasActive.current = active
  }, [active])

  function choose(option: SleepOption): void {
    player.setSleepTimer(option)
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        className={`icon-btn sleep-btn${active ? ' is-on' : ''}`}
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        aria-label="Sleep timer"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Sleep timer"
      >
        <Icon name="sleep" size={21} />
        {player.sleepRemaining !== null && (
          <span className="sleep-dot" aria-hidden="true" />
        )}
      </button>
      {open &&
        createPortal(
          <div
            className="sleep-sheet-backdrop"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false)
            }}
          >
            <div className="sleep-sheet" role="menu" aria-label="Sleep timer">
              <p className="sleep-sheet-title">Sleep timer</p>
              <p className="sleep-sheet-note">
                {player.sleepAtTrackEnd
                  ? player.sleepRemaining !== null
                    ? `Pauses the music at the end of this track (${formatCountdown(player.sleepRemaining)} left).`
                    : 'Pauses the music at the end of this track.'
                  : player.sleepRemaining !== null
                    ? `Pauses the music in ${formatCountdown(player.sleepRemaining)}.`
                    : 'Pauses the music when the time is up.'}
              </p>
              <div className="sleep-sheet-grid">
                {[15, 30, 45, 60].map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    role="menuitem"
                    className="sleep-option"
                    onClick={() => choose(minutes)}
                  >
                    In {minutes} min
                  </button>
                ))}
              </div>
              <button
                type="button"
                role="menuitem"
                className="sleep-option sleep-row"
                onClick={() => choose('end')}
              >
                At end of track
              </button>
              <button
                type="button"
                role="menuitem"
                className="sleep-option sleep-row"
                onClick={() => choose(null)}
                disabled={!active}
              >
                Turn off
              </button>
              <button type="button" className="sleep-option sleep-row sleep-cancel" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
