import { Icon } from './Icon'

interface StatePanelProps {
  title: string
  message: string
  actionLabel?: string
  onAction?: () => void
  tone?: 'error' | 'empty'
}

export function StatePanel({ title, message, actionLabel, onAction, tone = 'empty' }: StatePanelProps) {
  return (
    <div className={`state-panel state-panel-${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <div className="state-icon">
        <Icon name={tone === 'error' ? 'alert' : 'music'} size={24} />
      </div>
      <h2>{title}</h2>
      <p>{message}</p>
      {actionLabel && onAction && (
        <button type="button" className="btn-primary" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}
