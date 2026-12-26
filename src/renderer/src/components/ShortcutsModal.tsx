import { useEffect, useRef } from 'react'
import { Icon } from './Icon'

interface ShortcutsModalProps {
  onClose: () => void
}

const SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'Space', action: 'Play or pause' },
  { keys: 'N', action: 'Next track' },
  { keys: 'P', action: 'Previous track (restart after 3 seconds)' },
  { keys: 'Arrow keys', action: 'Move focus through every control in the app' },
  { keys: 'Shift + ← / →', action: 'Seek back or forward 5 seconds' },
  { keys: 'Shift + ↑ / ↓', action: 'Volume up or down' },
  { keys: 'M', action: 'Mute or unmute' },
  { keys: 'L', action: 'Change loop mode' },
  { keys: 'S', action: 'Shuffle the queue' },
  { keys: 'Q', action: 'Open or close the queue' },
  { keys: 'Y', action: 'Open or close lyrics' },
  { keys: 'F', action: 'Open the full screen visualizer' },
  { keys: '?', action: 'Show or hide this list' },
  { keys: 'Esc', action: 'Close a dialog, panel or full screen view' }
]

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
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

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">Accessibility</p>
            <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            title="Close"
          >
            <Icon name="close" size={19} />
          </button>
        </div>
        <p className="confirm-message">
          These keys work when you are not typing in a text field. You can turn them off in Settings ›
          Accessibility.
        </p>
        <ul className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <li key={item.keys}>
              <kbd>{item.keys}</kbd>
              <span>{item.action}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
