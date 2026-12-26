import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  LocalPlaylist,
  PlayStats,
  SmartField,
  SmartOp,
  SmartRule,
  Song
} from '../../../shared/types'
import { AsciiCauldron } from '../components/AsciiCauldron'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { SMART_FIELDS, SMART_OPS, evaluateSmartPlaylist, newRuleId } from '../smart'

interface SmartPlaylistEditorViewProps {
  playlistId: string | null
  localPlaylists: LocalPlaylist[]
  onBack: () => void
  onSaved: (playlist: LocalPlaylist) => void
  cauldronEnabled?: boolean
  genreVersion?: number
}

function fieldKind(field: SmartField): 'text' | 'number' | 'boolean' {
  return SMART_FIELDS.find((item) => item.value === field)?.kind ?? 'text'
}

function defaultOp(field: SmartField): SmartOp {
  const kind = fieldKind(field)
  if (kind === 'boolean') return 'is'
  if (kind === 'number') return 'gte'
  return 'contains'
}

function opsFor(field: SmartField): Array<{ value: SmartOp; label: string }> {
  if (fieldKind(field) === 'boolean') return SMART_OPS.filter((op) => op.value === 'is')
  return SMART_OPS
}

const PREVIEW_LIMIT = 8

export function SmartPlaylistEditorView({
  playlistId,
  localPlaylists,
  onBack,
  onSaved,
  cauldronEnabled = true,
  genreVersion = 0
}: SmartPlaylistEditorViewProps) {
  const existing = playlistId ? localPlaylists.find((item) => item.id === playlistId) : undefined
  const hydratedIdRef = useRef<string | null>(existing ? existing.id : null)

  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [match, setMatch] = useState<'all' | 'any'>(existing?.match ?? 'all')
  const [rules, setRules] = useState<SmartRule[]>(
    existing && existing.rules.length > 0
      ? existing.rules
      : [{ id: newRuleId(), field: 'genre', op: 'contains', value: '' }]
  )
  const [library, setLibrary] = useState<Song[]>([])
  const [stats, setStats] = useState<PlayStats>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (!existing || hydratedIdRef.current === existing.id) return
    hydratedIdRef.current = existing.id
    setName(existing.name)
    setDescription(existing.description)
    setMatch(existing.match)
    setRules(
      existing.rules.length > 0
        ? existing.rules
        : [{ id: newRuleId(), field: 'genre', op: 'contains', value: '' }]
    )
  }, [existing])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    Promise.all([window.tosho.getLibrarySongs(), window.tosho.getStats()])
      .then(([songs, playStats]) => {
        if (cancelled) return
        setLibrary(songs)
        setStats(playStats)
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setLoadError(reason instanceof Error ? reason.message : 'Could not load your library.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey, genreVersion])

  const preview = useMemo(() => {
    if (library.length === 0) return []
    return evaluateSmartPlaylist({ rules, match }, library, stats)
  }, [rules, match, library, stats])

  function updateRule(id: string, patch: Partial<SmartRule>): void {
    setRules((list) => list.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)))
  }

  function changeField(id: string, field: SmartField): void {
    const op = defaultOp(field)
    const value = fieldKind(field) === 'boolean' ? 'true' : ''
    updateRule(id, { field, op, value })
  }

  function addRule(): void {
    setRules((list) => [...list, { id: newRuleId(), field: 'genre', op: 'contains', value: '' }])
  }

  function removeRule(id: string): void {
    setRules((list) => (list.length <= 1 ? list : list.filter((rule) => rule.id !== id)))
  }

  async function handleSave(): Promise<void> {
    if (saving) return
    setSaveError(null)
    if (!name.trim()) {
      setSaveError('Give the smart playlist a name.')
      return
    }
    if (rules.length === 0) {
      setSaveError('Add at least one rule.')
      return
    }
    setSaving(true)
    try {
      const saved = await window.tosho.saveLocalPlaylist({
        id: playlistId ?? undefined,
        name,
        description,
        kind: 'smart',
        rules,
        match
      })
      onSaved(saved)
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : 'Could not save this smart playlist.')
      setSaving(false)
    }
  }

  return (
    <section className="page detail-page" aria-label="Smart playlist editor">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      <header className="page-head">
        <div>
          <p className="eyebrow">Playlists</p>
          <h1>{playlistId ? 'Edit smart playlist' : 'New smart playlist'}</h1>
          <p className="page-subtitle">
            Add rules below. tosho builds the track list from your library every time you open it.
          </p>
        </div>
      </header>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading your library…</span>
        </div>
      ) : loadError ? (
        <StatePanel
          tone="error"
          title="Could not load your library"
          message={loadError}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : (
        <>
          <div className="smart-editor">
            <div className="field">
              <label htmlFor="smart-name">Playlist name</label>
              <input
                id="smart-name"
                type="text"
                placeholder="Late night jazz"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={saving}
                maxLength={80}
              />
            </div>

            <div className="field">
              <label htmlFor="smart-description">Description (optional)</label>
              <input
                id="smart-description"
                type="text"
                placeholder="What this playlist is for"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                disabled={saving}
                maxLength={160}
              />
            </div>

            <div className="field">
              <label htmlFor="smart-match">Match rules</label>
              <select
                id="smart-match"
                className="sort-select"
                value={match}
                onChange={(event) => setMatch(event.target.value === 'any' ? 'any' : 'all')}
                disabled={saving}
              >
                <option value="all">All rules must match</option>
                <option value="any">Any rule can match</option>
              </select>
            </div>

            <div className="smart-rules">
              <p className="eyebrow">Rules</p>
              {rules.map((rule, index) => {
                const kind = fieldKind(rule.field)
                return (
                  <div
                    className="smart-rule"
                    key={rule.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginTop: 10
                    }}
                  >
                    <span
                      className="smart-rule-index"
                      aria-hidden="true"
                      style={{ width: 18, color: 'var(--faint)', fontSize: 12, textAlign: 'right' }}
                    >
                      {index + 1}
                    </span>
                    <select
                      className="sort-select"
                      aria-label={`Rule ${index + 1} field`}
                      value={rule.field}
                      onChange={(event) => changeField(rule.id, event.target.value as SmartField)}
                      disabled={saving}
                    >
                      {SMART_FIELDS.map((field) => (
                        <option key={field.value} value={field.value}>
                          {field.label}
                        </option>
                      ))}
                    </select>
                    <select
                      className="sort-select"
                      aria-label={`Rule ${index + 1} operator`}
                      value={rule.op}
                      onChange={(event) =>
                        updateRule(rule.id, { op: event.target.value as SmartOp })
                      }
                      disabled={saving}
                    >
                      {opsFor(rule.field).map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                    {kind === 'boolean' ? (
                      <select
                        className="sort-select"
                        aria-label={`Rule ${index + 1} value`}
                        value={rule.value === 'true' ? 'true' : 'false'}
                        onChange={(event) => updateRule(rule.id, { value: event.target.value })}
                        disabled={saving}
                      >
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </select>
                    ) : (
                      <input
                        className="sort-select smart-rule-value"
                        type={kind === 'number' ? 'number' : 'text'}
                        aria-label={`Rule ${index + 1} value`}
                        placeholder={kind === 'number' ? '0' : 'Value'}
                        value={rule.value}
                        onChange={(event) => updateRule(rule.id, { value: event.target.value })}
                        disabled={saving}
                        spellCheck={false}
                        style={{ width: 150 }}
                      />
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => removeRule(rule.id)}
                      disabled={rules.length === 1 || saving}
                      title="Remove rule"
                      aria-label={`Remove rule ${index + 1}`}
                    >
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                )
              })}
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn-ghost btn-small" onClick={addRule} disabled={saving}>
                  <Icon name="plus" size={16} />
                  <span>Add rule</span>
                </button>
              </div>
            </div>

            {saveError && (
              <div className="form-error" role="alert" style={{ marginTop: 16 }}>
                <Icon name="alert" size={17} />
                <span>{saveError}</span>
              </div>
            )}

            <div className="hero-actions" style={{ marginTop: 22 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {saving ? (
                  <Icon name="spinner" size={17} className="icon-spin" />
                ) : (
                  <Icon name="check" size={17} />
                )}
                <span>{saving ? 'Saving…' : 'Save smart playlist'}</span>
              </button>
              <button type="button" className="btn-ghost" onClick={onBack} disabled={saving}>
                Cancel
              </button>
            </div>
          </div>

          <section className="home-section" style={{ marginTop: 34 }}>
            <div className="section-head">
              <div>
                <h2>Preview</h2>
                <p className="section-sub">
                  {library.length === 0
                    ? 'Your library returned no tracks, so the preview is empty.'
                    : `${preview.length} of ${library.length} tracks in your library match.`}
                </p>
              </div>
            </div>
            {cauldronEnabled && <AsciiCauldron songs={preview} />}
            {preview.length === 0 ? (
              <p className="empty-note">No tracks match these rules yet. Change a rule to see results.</p>
            ) : (
              <>
                <div
                  style={{
                    display: 'grid',
                    gap: 2,
                    marginTop: 8
                  }}
                >
                  {preview.slice(0, PREVIEW_LIMIT).map((song, index) => (
                    <div
                      key={song.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '8px 12px',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.045)'
                      }}
                    >
                      <span style={{ width: 24, color: 'var(--faint)', fontSize: 12 }}>{index + 1}</span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span className="track-title" style={{ display: 'block' }}>
                          {song.title}
                        </span>
                        <span className="track-sub" style={{ display: 'block' }}>
                          {song.artist}
                          {song.album ? ` · ${song.album}` : ''}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                {preview.length > PREVIEW_LIMIT && (
                  <p className="empty-note">
                    Showing the first {PREVIEW_LIMIT} of {preview.length} matching tracks.
                  </p>
                )}
              </>
            )}
          </section>
        </>
      )}
    </section>
  )
}
