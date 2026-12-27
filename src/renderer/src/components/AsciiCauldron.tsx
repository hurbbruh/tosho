import type { Song } from '../../../shared/types'
import { WitchCauldron } from './WitchCauldron'

interface AsciiCauldronProps {
  songs: Song[]
  className?: string
}

export function AsciiCauldron({ songs, className }: AsciiCauldronProps) {
  const count = songs.length
  const names = songs.slice(0, 3).map((song) => song.title)
  return (
    <div
      className={`cauldron cauldron-live${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={`Cauldron with ${count} ${count === 1 ? 'track' : 'tracks'} bubbling`}
    >
      <WitchCauldron className="cauldron-scene" />
      <div className="cauldron-copy">
        <strong className="cauldron-title">
          {count > 0 ? `${count} ${count === 1 ? 'track' : 'tracks'} in the brew` : 'The brew is empty'}
        </strong>
        <span className="cauldron-sub">
          {names.length > 0 ? names.join(' · ') : 'Add a rule to stir in some tracks.'}
        </span>
      </div>
    </div>
  )
}
