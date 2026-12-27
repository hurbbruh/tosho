import type { AppSettings } from '../../shared/types'

export const BUILTIN_EQ: Array<{ id: 'flat' | 'bass' | 'vocal' | 'rock' | 'electronic' | 'spatial'; label: string }> = [
  { id: 'flat', label: 'Flat' },
  { id: 'bass', label: 'Bass boost' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'rock', label: 'Rock' },
  { id: 'electronic', label: 'Electronic' },
  { id: 'spatial', label: 'Spatial' }
]

export const EQ_PRESETS: Record<string, [number, number, number]> = {
  flat: [0, 0, 0],
  bass: [8, 0, 1],
  vocal: [0, 4, 2],
  rock: [4, -1, 4],
  electronic: [6, 1, 3],
  spatial: [0, 0, 0]
}

function clampBand(value: unknown): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.max(-12, Math.min(12, Math.round(number)))
}

export function resolveEqBands(
  settings: Pick<AppSettings, 'audioPreset' | 'customEq' | 'savedEqPresets'>
): [number, number, number] {
  const preset = settings.audioPreset
  if (preset === 'custom') {
    return [clampBand(settings.customEq?.low), clampBand(settings.customEq?.mid), clampBand(settings.customEq?.high)]
  }
  if (preset.startsWith('saved:')) {
    const id = preset.slice('saved:'.length)
    const saved = Array.isArray(settings.savedEqPresets)
      ? settings.savedEqPresets.find((item) => item.id === id)
      : undefined
    if (saved) return [clampBand(saved.low), clampBand(saved.mid), clampBand(saved.high)]
    return [0, 0, 0]
  }
  return EQ_PRESETS[preset] ?? [0, 0, 0]
}

export function isValidAudioPreset(value: unknown): value is AppSettings['audioPreset'] {
  if (typeof value !== 'string') return false
  if (value === 'custom' || value.startsWith('saved:')) return true
  return Object.prototype.hasOwnProperty.call(EQ_PRESETS, value)
}

export { clampBand }
