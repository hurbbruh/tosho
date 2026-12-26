import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type {
  AppPaths,
  AppSettings,
  GenreProgress,
  InstalledItem,
  SettingsPatch,
  ThemeColors
} from '../../../shared/types'
import { CAT_PATTERNS, CAT_PERSONALITIES, catPersonality } from '../../../shared/cats'
import { BUILTIN_EQ, resolveEqBands } from '../eq'
import {
  BASE_DARK,
  BASE_LIGHT,
  CAT_THEMES,
  CUSTOM_THEME_ID,
  THEMES,
  catThemeDef,
  resolveTheme
} from '../../../shared/themes'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Icon } from '../components/Icon'
import { ShortcutsModal } from '../components/ShortcutsModal'

const CUSTOM_COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: 'bg', label: 'Background' },
  { key: 'surface', label: 'Cards and panels' },
  { key: 'text', label: 'Text' },
  { key: 'muted', label: 'Muted text' },
  { key: 'accent', label: 'Accent' },
  { key: 'accentStrong', label: 'Bright accent' },
  { key: 'accentInk', label: 'Text on accent' },
  { key: 'danger', label: 'Danger' }
]

interface SettingsViewProps {
  settings: AppSettings
  onSave: (patch: SettingsPatch) => void | Promise<void>
  onReplayWalkthrough: () => void
  onOpenLegal: () => void
  onDeleteLocalData: () => void | Promise<void>
  username: string
  serverUrl: string
  onSignOut: () => void | Promise<void>
  signingOut: boolean
  onBack: () => void
}

const LYRIC_PROVIDERS: Array<{ id: string; label: string; note: string }> = [
  { id: 'lrclib', label: 'LRCLIB', note: 'Open lyrics database with a public API.' },
  { id: 'lyricsovh', label: 'Lyrics.ovh', note: 'Public lyrics API.' },
  { id: 'genius', label: 'Genius', note: 'Reads public song pages.' },
  { id: 'musixmatch', label: 'Musixmatch', note: 'Reads public song pages.' },
  { id: 'azlyrics', label: 'AZLyrics', note: 'Reads public song pages.' },
  { id: 'letras', label: 'Letras.mus.br', note: 'Reads public song pages.' }
]

interface ToggleProps {
  label: string
  hint?: string
  checked: boolean
  onChange: (value: boolean) => void
}

function Toggle({ label, hint, checked, onChange }: ToggleProps) {
  return (
    <label className="setting-row">
      <span className="setting-row-text">
        <span className="setting-label">{label}</span>
        {hint && <span className="setting-hint">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

const GAIN_MIN = -40
const GAIN_MAX = 12

function HoldButton({
  label,
  onStep,
  disabled,
  className,
  children
}: {
  label: string
  onStep: () => void
  disabled?: boolean
  className?: string
  children: ReactNode
}) {
  const startRef = useRef<number | null>(null)
  const repeatRef = useRef<number | null>(null)
  const stepRef = useRef(onStep)
  stepRef.current = onStep

  const stop = (): void => {
    if (startRef.current !== null) window.clearTimeout(startRef.current)
    if (repeatRef.current !== null) window.clearInterval(repeatRef.current)
    startRef.current = null
    repeatRef.current = null
  }

  useEffect(() => stop, [])

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      aria-label={label}
      title={label}
      onPointerDown={() => {
        if (disabled) return
        stepRef.current()
        startRef.current = window.setTimeout(() => {
          repeatRef.current = window.setInterval(() => stepRef.current(), 70)
        }, 400)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
    >
      {children}
    </button>
  )
}

function friendlyError(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback
}

export function SettingsView({
  settings,
  onSave,
  onReplayWalkthrough,
  onOpenLegal,
  onDeleteLocalData,
  username,
  serverUrl,
  onSignOut,
  signingOut,
  onBack
}: SettingsViewProps) {
  const [spotifyClientId, setSpotifyClientId] = useState(settings.spotifyClientId)
  const [spotifyClientSecret, setSpotifyClientSecret] = useState(settings.spotifyClientSecret)
  const [paths, setPaths] = useState<AppPaths | null>(null)
  const [installed, setInstalled] = useState<InstalledItem[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [genreProgress, setGenreProgress] = useState<GenreProgress | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [accountStep, setAccountStep] = useState<'hidden' | 'confirm' | 'shown'>('hidden')
  const [eqName, setEqName] = useState('')
  const isPhoneApp = document.documentElement.classList.contains('is-ios')

  async function refreshPaths(): Promise<void> {
    try {
      const [nextPaths, nextInstalled] = await Promise.all([
        window.tosho.getPaths(),
        window.tosho.getInstalled()
      ])
      setPaths(nextPaths)
      setInstalled(nextInstalled)
    } catch (reason) {
      setError(friendlyError(reason, 'Could not read the app folders.'))
    }
  }

  useEffect(() => {
    if (isPhoneApp) return
    void refreshPaths()
  }, [isPhoneApp])

  useEffect(() => {
    return window.tosho.onGenreProgress((progress) => setGenreProgress(progress))
  }, [])

  async function matchGenres(): Promise<void> {
    setError(null)
    setMessage(null)
    try {
      const progress = await window.tosho.enrichGenres()
      setGenreProgress(progress)
      setMessage(
        progress.matched > 0
          ? `Matched a genre online for ${progress.matched} songs. Smart playlists and Auto DJ now use them.`
          : 'Every song already has a genre, or no online match was found.'
      )
    } catch (reason) {
      setError(friendlyError(reason, 'Could not look up genres online.'))
    }
  }

  function apply(patch: SettingsPatch): Promise<void> {
    setError(null)
    try {
      return Promise.resolve(onSave(patch)).catch((reason: unknown) => {
        setError(friendlyError(reason, 'Could not save this setting.'))
      })
    } catch (reason) {
      setError(friendlyError(reason, 'Could not save this setting.'))
      return Promise.resolve()
    }
  }

  function toggleProvider(id: string, enabled: boolean): void {
    const current = new Set(settings.lyricsProviders)
    if (enabled) current.add(id)
    else current.delete(id)
    const ordered = LYRIC_PROVIDERS.map((provider) => provider.id).filter((providerId) => current.has(providerId))
    apply({ lyricsProviders: ordered })
  }

  async function saveSpotifyKeys(): Promise<void> {
    setMessage(null)
    await apply({ spotifyClientId: spotifyClientId.trim(), spotifyClientSecret: spotifyClientSecret.trim() })
    setMessage(isPhoneApp ? 'Spotify keys saved on this iPhone.' : 'Spotify keys saved on this computer.')
  }

  async function changeMusicFolder(): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const chosen = await window.tosho.chooseInstallDir()
      if (chosen) {
        await onSave({ installDir: chosen })
        setMessage(`Music folder set to ${chosen}`)
      }
      await refreshPaths()
    } catch (reason) {
      setError(friendlyError(reason, 'Could not change the music folder.'))
    } finally {
      setBusy(false)
    }
  }

  async function openMusicFolder(): Promise<void> {
    setError(null)
    try {
      await window.tosho.openInstallFolder()
    } catch (reason) {
      setError(friendlyError(reason, 'Could not open the music folder.'))
    }
  }

  async function backupNow(): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const target = await window.tosho.backupNow()
      setMessage(`Backup saved to ${target}`)
    } catch (reason) {
      setError(friendlyError(reason, 'Could not make a backup.'))
    } finally {
      setBusy(false)
    }
  }

  async function deleteLocalData(): Promise<void> {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onDeleteLocalData()
    } catch (reason) {
      setError(friendlyError(reason, 'Could not delete local data.'))
    } finally {
      setBusy(false)
    }
  }

  const currentTheme = resolveTheme(settings.themePreset, settings.customTheme)
  const currentCatPreset = catThemeDef(settings.catTheme)
  const currentEq = resolveEqBands(settings)
  const eqBands: Array<{ key: 'low' | 'mid' | 'high'; label: string }> = [
    { key: 'low', label: 'Bass' },
    { key: 'mid', label: 'Mid' },
    { key: 'high', label: 'Treble' }
  ]

  function setEqBand(key: 'low' | 'mid' | 'high', value: number): void {
    const bands = { low: currentEq[0], mid: currentEq[1], high: currentEq[2] }
    bands[key] = Math.max(-12, Math.min(12, Math.round(value)))
    apply({ audioPreset: 'custom', customEq: bands })
  }

  function saveEqPreset(): void {
    const name = eqName.trim().slice(0, 40)
    if (!name) return
    const preset = {
      id: `eq-${Date.now().toString(36)}`,
      name,
      low: currentEq[0],
      mid: currentEq[1],
      high: currentEq[2]
    }
    apply({ savedEqPresets: [...settings.savedEqPresets, preset], audioPreset: `saved:${preset.id}` })
    setEqName('')
    setMessage(`Saved sound preset "${name}".`)
  }

  function deleteEqPreset(id: string): void {
    const next = settings.savedEqPresets.filter((item) => item.id !== id)
    const patch: SettingsPatch = { savedEqPresets: next }
    if (settings.audioPreset === `saved:${id}`) {
      patch.audioPreset = 'custom'
      patch.customEq = { low: currentEq[0], mid: currentEq[1], high: currentEq[2] }
    }
    apply(patch)
  }

  function selectTheme(id: string): void {
    if (id === CUSTOM_THEME_ID) {
      apply({ themePreset: CUSTOM_THEME_ID, customTheme: { ...(currentTheme.light ? BASE_LIGHT : BASE_DARK) } })
    } else {
      apply({ themePreset: id })
    }
  }

  function setCustomColor(key: keyof ThemeColors, value: string): void {
    apply({ themePreset: CUSTOM_THEME_ID, customTheme: { ...settings.customTheme, [key]: value } })
  }

  function selectCatTheme(id: string): void {
    if (id === 'custom') {
      apply({ catTheme: 'custom', customCat: { ...(currentCatPreset?.colors ?? CAT_THEMES[0].colors) } })
    } else {
      apply({ catTheme: id })
    }
  }

  const consentText = settings.consentAcceptedAt
    ? new Date(settings.consentAcceptedAt).toLocaleString()
    : 'Not accepted yet'

  return (
    <section className="page detail-page settings-page" aria-labelledby="settings-title">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      <header className="page-head">
        <div>
          <p className="eyebrow">tosho</p>
          <h1 id="settings-title">Settings</h1>
          <p className="page-subtitle">
            {isPhoneApp
              ? 'Change playback, lyrics, display and privacy options.'
              : 'Change playback, sound, lyrics, imports and local data options.'}
          </p>
        </div>
      </header>

      {error && (
        <div className="form-error" role="alert">
          <Icon name="alert" size={17} />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="info-note settings-message" role="status">
          <Icon name="check" size={16} />
          <span>{message}</span>
        </div>
      )}

      <section className="settings-section" aria-labelledby="settings-playback">
        <h2 id="settings-playback">Playback</h2>
        <p className="settings-section-desc">Choose which player features and mixes are shown.</p>
        <div className="settings-card">
          <Toggle
            label="Random mix buttons"
            hint="Show Random mix on albums, playlists, genres and favorites. It drops you at a random track and shuffles the rest of the list."
            checked={settings.enableRandomMix}
            onChange={(value) => apply({ enableRandomMix: value })}
          />
          <Toggle
            label="Shuffle while listening"
            hint="Show the Shuffle button in the player bar. It reshuffles what you are listening to now and keeps the current track playing."
            checked={settings.enableShuffleToggle}
            onChange={(value) => apply({ enableShuffleToggle: value })}
          />
          <Toggle
            label="Auto DJ"
            hint="After the queue ends, Auto DJ picks more tracks. It favours genres you listen to, avoids tracks you skip, and now and then adds a hidden gem it thinks you will like."
            checked={settings.autoDjEnabled}
            onChange={(value) => apply({ autoDjEnabled: value })}
          />
          <Toggle
            label="Send play counts to Navidrome"
            hint="Scrobble a track to your Navidrome server when it finishes. The server then updates its own play counts."
            checked={settings.scrobbleToServer}
            onChange={(value) => apply({ scrobbleToServer: value })}
          />
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-sleep">
        <h2 id="settings-sleep">Sleep timer</h2>
        <div className="settings-card">
          <Toggle
            label="Sleep timer"
            hint="Show the sleep timer button and menu in the player bar. Choose 15, 30, 45 or 60 minutes, or stop at the end of the current track."
            checked={settings.sleepTimerEnabled}
            onChange={(value) => apply({ sleepTimerEnabled: value })}
          />
        </div>
      </section>

      {!isPhoneApp && (
      <section className="settings-section" aria-labelledby="settings-visualizer">
        <h2 id="settings-visualizer">Visualizer</h2>
        <div className="settings-card">
          <Toggle
            label="Show visualizer"
            hint="Draw live audio in the player bar and full screen."
            checked={settings.visualizerEnabled}
            onChange={(value) => apply({ visualizerEnabled: value })}
          />
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Visualizer style</span>
              <span className="setting-hint">Pick how the audio is drawn.</span>
            </span>
            <select
              className="settings-input"
              value={settings.visualizerStyle}
              onChange={(event) => apply({ visualizerStyle: event.target.value as AppSettings['visualizerStyle'] })}
              disabled={!settings.visualizerEnabled}
            >
              <option value="butterchurn">Butterchurn</option>
              <option value="bars">Bars</option>
              <option value="wave">Wave</option>
              <option value="mirror">Mirrored bars</option>
              <option value="radial">Radial bars</option>
              <option value="dots">Dot columns</option>
              <option value="rings">Rings</option>
              <option value="orbit">Orbit</option>
            </select>
          </label>
          <p className="setting-hint">
            Click the visualizer in the player bar to open the full screen view. Butterchurn has a long
            Preset list with about 470 preset visualizers. Pick one from the list, or leave it on Auto
            to change about every 28 seconds. Click the canvas for a random next preset. The other styles
            show the album art behind them. Press Esc to leave.
          </p>
        </div>
      </section>
      )}

      <section className="settings-section" aria-labelledby="settings-screen">
        <h2 id="settings-screen">Screen setup</h2>
        <p className="settings-section-desc">
          {isPhoneApp
            ? 'Pick how the play bar and the progress bar look.'
            : 'Move the player bar to any side of the window, and pick how the progress bar looks.'}
        </p>
        <div className="settings-card">
          {!isPhoneApp && (
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Player bar position</span>
              <span className="setting-hint">Choose where the player bar sits. Side panels and lyrics never cover it.</span>
            </span>
            <select
              className="settings-input"
              value={settings.playbarPosition}
              onChange={(event) => apply({ playbarPosition: event.target.value as AppSettings['playbarPosition'] })}
            >
              <option value="bottom">Bottom</option>
              <option value="top">Top</option>
              <option value="left">Left side</option>
              <option value="right">Right side</option>
            </select>
          </label>
          )}
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Play bar style</span>
              <span className="setting-hint">Change the colors of the play bar to match the witch theme.</span>
            </span>
            <select
              className="settings-input"
              value={settings.playbarStyle}
              onChange={(event) => apply({ playbarStyle: event.target.value as AppSettings['playbarStyle'] })}
            >
              <option value="classic">Classic plum</option>
              <option value="potions">Bubbling potions</option>
              <option value="moonlit">Moonlit night</option>
              <option value="blood">Blood moon</option>
              <option value="spellbook">Old spellbook</option>
            </select>
          </label>
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Progress bar style</span>
              <span className="setting-hint">Stick with the witch theme. The candle burns down as the song plays.</span>
            </span>
            <select
              className="settings-input"
              value={settings.progressStyle}
              onChange={(event) => apply({ progressStyle: event.target.value as AppSettings['progressStyle'] })}
            >
              <option value="bar">Classic amber bar</option>
              <option value="candle">Burning candle</option>
              <option value="brew">Witch's brew</option>
              <option value="moon">Moon orb</option>
              <option value="wand">Magic wand sparks</option>
              <option value="ember">Witchfire embers</option>
              <option value="spider">Spider on a thread</option>
              <option value="crystal">Crystal ball</option>
            </select>
          </label>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-genres">
        <h2 id="settings-genres">Genres online</h2>
        <p className="settings-section-desc">
          tosho looks up a genre online for every song that has no genre on your Navidrome server. It sends
          only the artist name (and song title as a fallback) to the iTunes Search API and Deezer. Results
          stay local and make smart playlists and Auto DJ better.
        </p>
        <div className="settings-card">
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={() => void matchGenres()} disabled={genreProgress?.running}>
              <Icon name="sparkles" size={15} />
              <span>{genreProgress?.running ? 'Looking up genres…' : 'Match genres online now'}</span>
            </button>
            {genreProgress && (
              <span className="setting-hint">
                {genreProgress.running || genreProgress.total > 0
                  ? `${genreProgress.done} of ${genreProgress.total} songs checked · ${genreProgress.matched} matched`
                  : 'No songs are missing a genre.'}
              </span>
            )}
          </div>
          <p className="setting-hint">
            tosho also runs this lookup in the background after sign-in when songs are missing a genre.
          </p>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-flavor">
        <h2 id="settings-flavor">Flavor design</h2>
        <p className="settings-section-desc">
          {isPhoneApp
            ? 'Pick how Tosho and his artwork look. Turn an option off if you want a plainer screen.'
            : 'These placeholders stand in for the final artwork. Turn any of them off if you want a plainer screen.'}
        </p>
        <div className="settings-card">
          {!isPhoneApp && (
          <Toggle
            label="Header artwork placeholder"
            hint="Show the artwork placeholder on the home page and the sign-in screen. The final artwork is not ready yet."
            checked={settings.flavoredHat}
            onChange={(value) => apply({ flavoredHat: value })}
          />
          )}
          <Toggle
            label={isPhoneApp ? 'Smart playlist artwork' : 'Smart playlist artwork placeholder'}
            hint={
              isPhoneApp
                ? 'Show the artwork on smart playlists.'
                : 'Show the artwork placeholder on smart playlists. The final artwork is not ready yet.'
            }
            checked={settings.flavoredCauldron}
            onChange={(value) => apply({ flavoredCauldron: value })}
          />
          {!isPhoneApp && (
          <Toggle
            label="Mascot placeholder"
            hint="Show the mascot placeholder on the player bar. The final mascot art is not ready yet."
            checked={settings.blackCatMode}
            onChange={(value) => apply({ blackCatMode: value })}
          />
          )}
          <Toggle
            label="Tosho controls all the music"
            hint="Full control: at the end of every song Tosho drags in the next song himself, instead of only now and then. He picks by his personality and takes over the queue order."
            checked={settings.catFullControl}
            onChange={(value) => apply({ catFullControl: value })}
          />
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Tosho's personality</span>
              <span className="setting-hint">
                {catPersonality(settings.catPersonality).blurb} Tosho gets one random personality when tosho first runs. Pick your own at any time. Each personality has its own quips and genre taste.
              </span>
            </span>
            <select
              className="settings-input"
              value={settings.catPersonality}
              onChange={(event) => apply({ catPersonality: event.target.value as AppSettings['catPersonality'] })}
            >
              <option value="random">Surprise me (roll a new Tosho)</option>
              {CAT_PERSONALITIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Tosho's coat pattern</span>
              <span className="setting-hint">Pick how Tosho's fur is patterned. It works with any cat color.</span>
            </span>
            <select
              className="settings-input"
              value={settings.catPattern}
              onChange={(event) => apply({ catPattern: event.target.value })}
            >
              {CAT_PATTERNS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-theme">
        <h2 id="settings-theme">Colors and theme</h2>
        <p className="settings-section-desc">
          Pick a color preset for the whole app, including the cat and the player bar. 20 golden ratio
          presets are included: 15 dark and 5 light. You can also pick your own colors.
        </p>
        <div className="settings-card">
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Color theme</span>
              <span className="setting-hint">
                {currentTheme.light ? 'Light palette. ' : 'Dark palette. '}
                {settings.themePreset === CUSTOM_THEME_ID
                  ? 'Using your own colors.'
                  : 'Changes the color of everything in the app.'}
              </span>
            </span>
            <select
              className="settings-input"
              value={settings.themePreset}
              onChange={(event) => selectTheme(event.target.value)}
            >
              {THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.label}
                </option>
              ))}
              <option value={CUSTOM_THEME_ID}>Custom colors…</option>
            </select>
          </label>
          {settings.themePreset === CUSTOM_THEME_ID && (
            <div className="color-grid" role="group" aria-label="Custom theme colors">
              {CUSTOM_COLOR_FIELDS.map((field) => (
                <label className="color-field" key={field.key}>
                  <span>{field.label}</span>
                  <input
                    type="color"
                    value={settings.customTheme[field.key]}
                    onChange={(event) => setCustomColor(field.key, event.target.value)}
                    aria-label={field.label}
                  />
                </label>
              ))}
            </div>
          )}
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Tosho's colors</span>
              <span className="setting-hint">
                {settings.catTheme === 'follow'
                  ? 'Tosho follows the colors of the main theme.'
                  : settings.catTheme === 'custom'
                    ? 'Using your own colors for Tosho.'
                    : `Tosho preset: ${currentCatPreset?.label ?? 'Midnight black'}. It does not change the rest of the app.`}
              </span>
            </span>
            <select
              className="settings-input"
              value={settings.catTheme}
              onChange={(event) => selectCatTheme(event.target.value)}
            >
              <option value="follow">Follow app theme</option>
              {CAT_THEMES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
              <option value="custom">Custom cat colors…</option>
            </select>
          </label>
          {settings.catTheme === 'custom' && (
            <div className="color-grid" role="group" aria-label="Custom cat colors">
              <label className="color-field">
                <span>Fur</span>
                <input
                  type="color"
                  value={settings.customCat.fur}
                  onChange={(event) =>
                    apply({ catTheme: 'custom', customCat: { ...settings.customCat, fur: event.target.value } })
                  }
                  aria-label="Cat fur color"
                />
              </label>
              <label className="color-field">
                <span>Eyes</span>
                <input
                  type="color"
                  value={settings.customCat.eyes}
                  onChange={(event) =>
                    apply({ catTheme: 'custom', customCat: { ...settings.customCat, eyes: event.target.value } })
                  }
                  aria-label="Cat eye color"
                />
              </label>
              <label className="color-field">
                <span>Accent</span>
                <input
                  type="color"
                  value={settings.customCat.accent}
                  onChange={(event) =>
                    apply({ catTheme: 'custom', customCat: { ...settings.customCat, accent: event.target.value } })
                  }
                  aria-label="Cat accent color"
                />
              </label>
            </div>
          )}
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-accessibility">
        <h2 id="settings-accessibility">Accessibility</h2>
        <p className="settings-section-desc">
          {isPhoneApp
            ? 'Visual comfort options. Each one can be turned on or off.'
            : 'Keyboard controls, screen reader help and visual comfort options. Each one can be turned on or off.'}
        </p>
        <div className="settings-card">
          {!isPhoneApp && (
          <Toggle
            label="Keyboard shortcuts"
            hint="Arrow keys move focus through every control in the app. Space plays or pauses, N and P skip tracks, Shift + Left/Right seeks, Shift + Up/Down changes volume, M mutes, L loops, S shuffles, Q opens the queue, Y opens lyrics, F opens the visualizer, and ? shows the full list."
            checked={settings.keyboardShortcuts}
            onChange={(value) => apply({ keyboardShortcuts: value })}
          />
          )}
          {!isPhoneApp && (
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={() => setShowShortcuts(true)}>
              <Icon name="legal" size={15} />
              <span>Show keyboard shortcut list</span>
            </button>
          </div>
          )}
          {!isPhoneApp && (
          <Toggle
            label="Screen reader announcements"
            hint="Reads track changes, play and pause, volume and seek changes, the cat's lines, and download messages aloud through a live region."
            checked={settings.screenReader}
            onChange={(value) => apply({ screenReader: value })}
          />
          )}
          <Toggle
            label="Reduce motion"
            hint="Turns off most animations and moving effects. Also turns the cat into a still figure."
            checked={settings.reduceMotion}
            onChange={(value) => apply({ reduceMotion: value })}
          />
          <Toggle
            label="High contrast"
            hint="Adds stronger borders and brighter focus outlines to make controls easier to see."
            checked={settings.highContrast}
            onChange={(value) => apply({ highContrast: value })}
          />
        </div>
      </section>

      {!isPhoneApp && (
      <section className="settings-section" aria-labelledby="settings-audio">
        <h2 id="settings-audio">Audio</h2>
        <p className="settings-section-desc">
          These options shape the sound in the app. The volume slider in the player bar stays independent.
        </p>
        <div className="settings-card">
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Sound preset</span>
              <span className="setting-hint">Adjusts bass, mids and treble for the current playback.</span>
            </span>
            <select
              className="settings-input"
              value={settings.audioPreset}
              onChange={(event) => apply({ audioPreset: event.target.value as AppSettings['audioPreset'] })}
            >
              {BUILTIN_EQ.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
              <option value="custom">Custom EQ…</option>
              {settings.savedEqPresets.length > 0 && (
                <optgroup label="Saved presets">
                  {settings.savedEqPresets.map((preset) => (
                    <option key={preset.id} value={`saved:${preset.id}`}>
                      {preset.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <div className="eq-editor" role="group" aria-label="Equalizer">
            {eqBands.map((band, index) => (
              <label className="eq-row" key={band.key}>
                <span className="eq-label">{band.label}</span>
                <input
                  type="range"
                  className="range eq-range"
                  min={-12}
                  max={12}
                  step={1}
                  value={currentEq[index]}
                  onChange={(event) => setEqBand(band.key, Number(event.target.value))}
                  style={{ '--progress': `${((currentEq[index] + 12) / 24) * 100}%` } as CSSProperties}
                  aria-label={`${band.label} level in decibels`}
                />
                <span className="eq-value">
                  {currentEq[index] > 0 ? '+' : ''}
                  {currentEq[index]} dB
                </span>
              </label>
            ))}
            <div className="eq-save-row">
              <input
                type="text"
                className="settings-input eq-name"
                placeholder="Name your preset"
                value={eqName}
                maxLength={40}
                onChange={(event) => setEqName(event.target.value)}
                aria-label="New preset name"
              />
              <button
                type="button"
                className="btn-ghost btn-small"
                onClick={saveEqPreset}
                disabled={!eqName.trim()}
              >
                Save preset
              </button>
            </div>
            {settings.savedEqPresets.length > 0 && (
              <div className="eq-saved-list">
                {settings.savedEqPresets.map((preset) => (
                  <span key={preset.id} className="eq-saved-item">
                    <button
                      type="button"
                      className={`eq-saved-btn${settings.audioPreset === `saved:${preset.id}` ? ' is-active' : ''}`}
                      onClick={() => apply({ audioPreset: `saved:${preset.id}` })}
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      className="mini-btn"
                      onClick={() => deleteEqPreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      title={`Delete ${preset.name}`}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="setting-hint">Move a slider to make your own tune. Save it to keep it for later.</p>
          </div>
          <Toggle
            label="360° spatial audio"
            hint="Moves the sound around your head with HRTF surround. Headphones give the best result."
            checked={settings.spatialAudio}
            onChange={(value) => apply({ spatialAudio: value })}
          />
          <Toggle
            label="Mono audio"
            hint="Mix both stereo channels into one for single-speaker setups."
            checked={settings.monoAudio}
            onChange={(value) => apply({ monoAudio: value })}
          />
          <div className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Overall gain</span>
              <span className="setting-hint">
                Changes how loud all sound in the app is. Lower it when the volume slider is still too loud
                near the bottom. 0 dB keeps the normal level. Use − and + to change it by 1 dB. Hold a
                button to change it faster.
              </span>
            </span>
            <span className="gain-stepper" role="group" aria-label="Overall gain">
              <HoldButton
                className="gain-step-btn"
                label="Lower gain by 1 dB"
                disabled={settings.outputGainDb <= GAIN_MIN}
                onStep={() => void apply({ outputGainDb: Math.max(GAIN_MIN, settings.outputGainDb - 1) })}
              >
                −
              </HoldButton>
              <span className="gain-value" aria-live="polite">
                {settings.outputGainDb > 0 ? '+' : ''}
                {settings.outputGainDb} dB
              </span>
              <HoldButton
                className="gain-step-btn"
                label="Raise gain by 1 dB"
                disabled={settings.outputGainDb >= GAIN_MAX}
                onStep={() => void apply({ outputGainDb: Math.min(GAIN_MAX, settings.outputGainDb + 1) })}
              >
                +
              </HoldButton>
              <button
                type="button"
                className="mini-btn gain-reset"
                onClick={() => void apply({ outputGainDb: 0 })}
                disabled={settings.outputGainDb === 0}
                title="Reset overall gain to 0 dB"
              >
                Reset
              </button>
            </span>
          </div>
        </div>
      </section>
      )}

      <section className="settings-section" aria-labelledby="settings-lyrics">
        <h2 id="settings-lyrics">Lyrics</h2>
        <p className="settings-section-desc">
          The Lyrics button asks the sites you enable here. It sends only the track title, artist and album name.
        </p>
        <div className="settings-card">
          <Toggle
            label="Lyrics lookup"
            hint="Turn off to hide the microphone lyrics button and stop all lyric requests."
            checked={settings.lyricsEnabled}
            onChange={(value) => apply({ lyricsEnabled: value })}
          />
          <div className="provider-list">
            {LYRIC_PROVIDERS.map((provider) => (
              <label className="provider-item" key={provider.id}>
                <input
                  type="checkbox"
                  checked={settings.lyricsProviders.includes(provider.id)}
                  disabled={!settings.lyricsEnabled}
                  onChange={(event) => toggleProvider(provider.id, event.target.checked)}
                />
                <span className="setting-row-text">
                  <span className="setting-label">{provider.label}</span>
                  <span className="setting-hint">{provider.note}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="setting-hint">
            These sites are third parties. Scraping can stop working when a site changes. Their terms and privacy rules apply to your requests.
          </p>
        </div>
      </section>

      {!isPhoneApp && (
      <section className="settings-section" aria-labelledby="settings-imports">
        <h2 id="settings-imports">Imports and local files</h2>
        <p className="settings-section-desc">
          CSV playlist import works offline with your Navidrome server. Your own free Spotify Developer app keys add artist photos, genres and follower counts on artist pages. The keys stay on this device and are sent only to Spotify.
        </p>
        <div className="settings-card">
          <div className="settings-grid">
            <div className="field">
              <label htmlFor="settings-spotify-id">Spotify Client ID</label>
              <input
                id="settings-spotify-id"
                type="text"
                value={spotifyClientId}
                onChange={(event) => setSpotifyClientId(event.target.value)}
                placeholder="Paste your Client ID"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="settings-spotify-secret">Spotify Client Secret</label>
              <input
                id="settings-spotify-secret"
                type="password"
                value={spotifyClientSecret}
                onChange={(event) => setSpotifyClientSecret(event.target.value)}
                placeholder="Paste your Client Secret"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={saveSpotifyKeys}>
              Save Spotify keys
            </button>
          </div>
        </div>

        <div className="settings-card">
          <p className="settings-section-desc">
            {isPhoneApp
              ? 'Music you install from tosho stays inside the app on this iPhone. tosho keeps its backup of settings, playlists and stats in app storage.'
              : 'The Windows installer asks where the app files go. Music you install from tosho goes to your music folder. tosho keeps a backup of its settings, playlists and stats in Documents\Tosho\Backup.'}
          </p>
          <dl className="settings-paths">
            {!isPhoneApp && (
              <>
                <div>
                  <dt>Music folder</dt>
                  <dd>{paths?.installDir ?? settings.installDir ?? '…'}</dd>
                </div>
                <div>
                  <dt>Backup folder</dt>
                  <dd>{paths?.backupDir ?? '…'}</dd>
                </div>
                <div>
                  <dt>Data folder</dt>
                  <dd>{paths?.userData ?? '…'}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Installed tracks</dt>
              <dd>{installed.length > 0 ? `${installed.length} tracks installed with tosho` : 'No tracks installed yet'}</dd>
            </div>
          </dl>
          <div className="settings-actions">
            {!isPhoneApp && (
              <>
                <button type="button" className="btn-ghost btn-small" onClick={() => void changeMusicFolder()} disabled={busy}>
                  Change music folder
                </button>
                <button type="button" className="btn-ghost btn-small" onClick={() => void openMusicFolder()}>
                  Open music folder
                </button>
              </>
            )}
            <button type="button" className="btn-ghost btn-small" onClick={() => void backupNow()} disabled={busy}>
              <Icon name="backup" size={15} />
              <span>Back up now</span>
            </button>
          </div>
          <Toggle
            label="Automatic backup"
            hint={isPhoneApp ? 'Copy settings, playlists and stats to app storage after changes.' : 'Copy settings, playlists and stats to Documents\Tosho\Backup after changes.'}
            checked={settings.backupEnabled}
            onChange={(value) => apply({ backupEnabled: value })}
          />
        </div>
      </section>
      )}

      <section className="settings-section" aria-labelledby="settings-account">
        <h2 id="settings-account">Account</h2>
        <p className="settings-section-desc">
          Your signed-in username and your server address are private. They stay hidden unless you
          ask to see them, so they do not show on screen by accident.
        </p>
        <div className="settings-card">
          {accountStep === 'shown' ? (
            <>
              <div className="setting-row">
                <span className="setting-row-text">
                  <span className="setting-label">Signed in as</span>
                </span>
                <span className="settings-value account-value">{username}</span>
              </div>
              <div className="setting-row">
                <span className="setting-row-text">
                  <span className="setting-label">Server address</span>
                  <span className="setting-hint">This can be a private server IP. Do not show it on a shared screen.</span>
                </span>
                <span className="settings-value account-value">{serverUrl}</span>
              </div>
              <div className="settings-actions">
                <button type="button" className="btn-ghost btn-small" onClick={() => setAccountStep('hidden')}>
                  Hide account details
                </button>
              </div>
            </>
          ) : accountStep === 'confirm' ? (
            <>
              <p className="setting-hint">
                Are you sure you want to view this? The server address can be a private IP. Make sure
                nobody else can see your screen, for example during a stream or screen share.
              </p>
              <div className="settings-actions">
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => setAccountStep('hidden')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary btn-small"
                  onClick={() => setAccountStep('shown')}
                >
                  Yes, show account details
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="setting-hint">Username and server address are hidden.</p>
              <div className="settings-actions">
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => setAccountStep('confirm')}
                >
                  <span>View account details</span>
                </button>
              </div>
            </>
          )}
          <div className="settings-actions account-signout-row">
            <button
              type="button"
              className="btn-ghost btn-small account-signout-btn"
              onClick={() => void onSignOut()}
              disabled={signingOut}
            >
              <Icon name="logout" size={15} />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-privacy">
        <h2 id="settings-privacy">Privacy and data</h2>
        <p className="settings-section-desc">
          {isPhoneApp
            ? 'Your Navidrome password is stored only in app storage on this iPhone. Playlists, settings and play stats stay local. tosho has no analytics, ads or telemetry.'
            : 'Your Navidrome password is stored only on this computer and is encrypted with the operating system safe storage when it is available. Playlists, settings and play stats stay local. tosho has no analytics, ads or telemetry.'}
        </p>
        <div className="settings-card">
          <label className="setting-row">
            <span className="setting-row-text">
              <span className="setting-label">Consent</span>
              <span className="setting-hint">Recorded when you finish the welcome tour.</span>
            </span>
            <span className="settings-value">{consentText}</span>
          </label>
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={onOpenLegal}>
              <Icon name="legal" size={15} />
              <span>Open legal documents</span>
            </button>
          </div>
          <div className="settings-danger">
            <p className="setting-hint">
              {isPhoneApp
                ? 'Delete local data removes settings, playlists, play stats, downloaded music and the saved sign-in from this iPhone. It also withdraws your consent.'
                : 'Delete local data removes settings, playlists, play stats, installed-file records and the saved sign-in from this computer. Music files you installed are kept. It also withdraws your consent.'}
            </p>
            <button
              type="button"
              className="btn-danger btn-small"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
            >
              <Icon name="trash" size={15} />
              <span>Delete local data and sign out</span>
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-tour">
        <h2 id="settings-tour">Welcome tour</h2>
        <div className="settings-card">
          <p className="setting-hint">Replay the first-run walkthrough that explains each feature and setting.</p>
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={onReplayWalkthrough}>
              <Icon name="sparkles" size={15} />
              <span>Replay the welcome tour</span>
            </button>
          </div>
        </div>
      </section>
      {confirmDelete && (
        <ConfirmDialog
          title="Delete all local tosho data?"
          message={
            isPhoneApp
              ? 'This removes settings, playlists, play stats, downloaded music and the saved sign-in from this iPhone. This cannot be undone.'
              : 'This removes settings, playlists, play stats, installed-file records and the saved sign-in from this computer. Music files that you installed are kept. This cannot be undone.'
          }
          confirmLabel="Delete local data"
          busy={busy}
          busyLabel="Deleting…"
          onConfirm={() => void deleteLocalData()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
    </section>
  )
}
