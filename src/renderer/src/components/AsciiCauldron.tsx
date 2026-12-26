import type { Song } from '../../../shared/types'

interface AsciiCauldronProps {
  songs: Song[]
  className?: string
}

export function AsciiCauldron({ songs, className }: AsciiCauldronProps) {
  const count = songs.length
  return (
    <div
      className={`cauldron art-placeholder ${className ?? ''}`}
      role="img"
      aria-label="Smart playlist artwork placeholder"
    >
      <span>
        Smart playlist artwork placeholder
        {count > 0 ? ` · ${count} matching ${count === 1 ? 'track' : 'tracks'}` : ''}
      </span>
    </div>
  )
}
