import type { CatPersonalitySetting } from '../../../shared/types'
import type { PlayerState } from '../usePlayer'
import { ToshoMascot } from './ToshoMascot'

interface BlackCatProps {
  player: PlayerState
  personality: CatPersonalitySetting
  screenReader?: boolean
  pattern?: string
}

export function BlackCat({ player, pattern }: BlackCatProps) {
  const mood = player.isPlaying ? 'playing' : player.currentSong ? 'paused' : 'idle'
  return (
    <div className="cat-mascot-host" aria-hidden="true">
      <ToshoMascot size={64} mood={mood} pattern={pattern} />
    </div>
  )
}
