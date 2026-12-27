import type { CatThemeColors, ThemeColors } from './types'

export interface ThemeDef {
  id: string
  label: string
  light: boolean
  colors: ThemeColors
}

export interface CatThemeDef {
  id: string
  label: string
  colors: CatThemeColors
}

const GOLDEN_ANGLE = 137.507764

function hsl(h: number, s: number, l: number, a = 1): string {
  const hue = ((h % 360) + 360) % 360
  if (a >= 1) return `hsl(${hue.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`
  return `hsl(${hue.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a.toFixed(2)})`
}

export const BASE_DARK: ThemeColors = {
  bg: '#0f0b16',
  surface: '#1a1226',
  surfaceSoft: 'rgba(26, 18, 38, 0.78)',
  border: 'rgba(255, 255, 255, 0.09)',
  text: '#f5eefb',
  muted: '#b2a4c2',
  faint: '#9b8eac',
  accent: '#ffb454',
  accentStrong: '#ffc873',
  accentInk: '#2a1608',
  danger: '#ff9b9b'
}

export const BASE_LIGHT: ThemeColors = {
  bg: '#f3ede4',
  surface: '#fffaf2',
  surfaceSoft: 'rgba(255, 250, 242, 0.86)',
  border: 'rgba(70, 40, 90, 0.18)',
  text: '#2a1e38',
  muted: '#5f5270',
  faint: '#6f6282',
  accent: '#9a4e14',
  accentStrong: '#7f3d0a',
  accentInk: '#fff8ec',
  danger: '#b23a3a'
}

const DARK_NAMES = [
  'Midnight Plum',
  'Deep Sea',
  'Forest Spell',
  'Rust Ember',
  'Wine Cellar',
  'Storm Indigo',
  'Moss Cauldron',
  'Dusk Rose',
  'Copper Night',
  'Royal Ink',
  'Teal Abyss',
  'Ash Bark',
  'Night Orchard',
  'Smoke Amber',
  'Violet Haze'
]

const LIGHT_NAMES = ['Cream Parchment', 'Morning Mist', 'Lavender Day', 'Sage Paper', 'Peach Dawn']

function goldenDark(index: number): ThemeColors {
  const hue = (262 + index * GOLDEN_ANGLE) % 360
  const accentHue = (hue + GOLDEN_ANGLE * 2) % 360
  const offset = (index * 0.6180339887) % 1
  const bgL = 6 + offset * 3.5
  const surfaceL = bgL + 4.2
  const sat = 24 + offset * 14
  const accentL = 60 + offset * 8
  return {
    bg: hsl(hue, sat, bgL),
    surface: hsl(hue, sat, surfaceL),
    surfaceSoft: hsl(hue, sat, surfaceL, 0.8),
    border: hsl(hue, 35, 88, 0.11),
    text: hsl(hue + 24, 26, 95),
    muted: hsl(hue + 12, 16, 69),
    faint: hsl(hue + 8, 13, 56),
    accent: hsl(accentHue, 76, accentL),
    accentStrong: hsl(accentHue, 86, Math.min(80, accentL + 10)),
    accentInk: hsl(accentHue, 50, 9),
    danger: hsl(4, 78, 72)
  }
}

function goldenLight(index: number): ThemeColors {
  const hue = (48 + index * GOLDEN_ANGLE) % 360
  const accentHue = (hue + GOLDEN_ANGLE * 3) % 360
  const offset = (index * 0.6180339887) % 1
  const bgL = 93.5 + offset * 2.5
  return {
    bg: hsl(hue, 34 + offset * 10, bgL),
    surface: hsl(hue, 40, 98.5),
    surfaceSoft: hsl(hue, 40, 100, 0.86),
    border: hsl(hue, 26, 24, 0.16),
    text: hsl(hue, 30, 13),
    muted: hsl(hue, 14, 36),
    faint: hsl(hue, 12, 48),
    accent: hsl(accentHue, 64, 41 + offset * 4),
    accentStrong: hsl(accentHue, 72, 33),
    accentInk: hsl(hue, 30, 98),
    danger: hsl(2, 68, 42)
  }
}

export const THEMES: ThemeDef[] = [
  { id: 'base', label: 'Plum & Amber (dark)', light: false, colors: BASE_DARK },
  { id: 'base-light', label: 'Plum & Amber (light)', light: true, colors: BASE_LIGHT },
  ...DARK_NAMES.map((label, index) => ({
    id: `golden-dark-${index + 1}`,
    label: `Golden ${String(index + 1).padStart(2, '0')} · ${label}`,
    light: false,
    colors: goldenDark(index)
  })),
  ...LIGHT_NAMES.map((label, index) => ({
    id: `golden-light-${index + 1}`,
    label: `Golden Light ${index + 1} · ${label}`,
    light: true,
    colors: goldenLight(index)
  }))
]

export const CUSTOM_THEME_ID = 'custom'

export function isThemeId(value: unknown): value is string {
  return value === CUSTOM_THEME_ID || THEMES.some((theme) => theme.id === value)
}

export function themeDef(id: string): ThemeDef | undefined {
  return THEMES.find((theme) => theme.id === id)
}

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function cleanColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value.trim()) ? value.trim() : fallback
}

export function cleanThemeColors(value: unknown, base: ThemeColors = BASE_DARK): ThemeColors {
  const source = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof ThemeColors, unknown>>
  const out = {} as ThemeColors
  for (const key of Object.keys(base) as Array<keyof ThemeColors>) {
    out[key] = cleanColor(source[key], base[key])
  }
  return out
}

export function cleanCatColors(value: unknown, base: CatThemeColors = CAT_THEMES[0].colors): CatThemeColors {
  const source = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof CatThemeColors, unknown>>
  return {
    fur: cleanColor(source.fur, base.fur),
    eyes: cleanColor(source.eyes, base.eyes),
    accent: cleanColor(source.accent, base.accent)
  }
}

export const CAT_THEMES: CatThemeDef[] = [
  { id: 'midnight', label: 'Midnight black', colors: { fur: '#1b1329', eyes: '#ffd166', accent: '#ffb454' } },
  { id: 'ginger', label: 'Ginger', colors: { fur: '#b85c24', eyes: '#ffe08a', accent: '#ffbe6b' } },
  { id: 'tuxedo', label: 'Tuxedo', colors: { fur: '#23232e', eyes: '#8fd3ff', accent: '#bcd8ff' } },
  { id: 'snow', label: 'Snow white', colors: { fur: '#e9e4f2', eyes: '#3fa89c', accent: '#c9b8ff' } },
  { id: 'pumpkin', label: 'Pumpkin', colors: { fur: '#d96a1c', eyes: '#9be564', accent: '#ffcf70' } },
  { id: 'shadow', label: 'Shadow', colors: { fur: '#3b2b5c', eyes: '#ffb454', accent: '#d9a7ff' } },
  { id: 'rose', label: 'Rose', colors: { fur: '#a64d6b', eyes: '#ffe0e8', accent: '#ff9db5' } },
  { id: 'frost', label: 'Frost', colors: { fur: '#7fb7d6', eyes: '#ffffff', accent: '#bfe8ff' } }
]

export const CAT_THEME_FOLLOW = 'follow'
export const CAT_THEME_CUSTOM = 'custom'

export function catThemeDef(id: string): CatThemeDef | undefined {
  return CAT_THEMES.find((theme) => theme.id === id)
}

export function isCatThemeId(value: unknown): value is string {
  return value === CAT_THEME_FOLLOW || value === CAT_THEME_CUSTOM || CAT_THEMES.some((item) => item.id === value)
}

export interface ResolvedTheme {
  id: string
  light: boolean
  colors: ThemeColors
}

export function potionForTheme(id: string): string | null {
  if (id === 'base') return '#9b5cff'
  if (id === 'base-light') return '#7a45c4'
  const darkMatch = /^golden-dark-(\d+)$/.exec(id)
  if (darkMatch) {
    const hue = (262 + Number(darkMatch[1]) * GOLDEN_ANGLE + 46) % 360
    return hsl(hue, 72, 64)
  }
  const lightMatch = /^golden-light-(\d+)$/.exec(id)
  if (lightMatch) {
    const hue = (48 + Number(lightMatch[1]) * GOLDEN_ANGLE + 60) % 360
    return hsl(hue, 58, 46)
  }
  return null
}

export function resolveTheme(id: string, custom?: Partial<ThemeColors> | null): ResolvedTheme {
  if (id === CUSTOM_THEME_ID) {
    return { id: CUSTOM_THEME_ID, light: false, colors: cleanThemeColors(custom, BASE_DARK) }
  }
  const def = themeDef(id) ?? THEMES[0]
  return { id: def.id, light: def.light, colors: def.colors }
}

export function resolveCatTheme(
  catTheme: string,
  customCat: Partial<CatThemeColors> | null | undefined,
  theme: ThemeColors,
  light: boolean
): CatThemeColors {
  if (catTheme === CAT_THEME_CUSTOM) return cleanCatColors(customCat, CAT_THEMES[0].colors)
  const preset = catThemeDef(catTheme)
  if (preset) return preset.colors
  return {
    fur: light ? theme.text : theme.surface,
    eyes: light ? theme.accent : theme.accentStrong,
    accent: theme.accent
  }
}
