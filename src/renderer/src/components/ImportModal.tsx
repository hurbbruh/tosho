import { useEffect, useState } from 'react'
import type { ImportResult, LocalPlaylist, PlaylistSummary } from '../../../shared/types'
import { Icon } from './Icon'

interface ImportModalProps {
  onClose: () => void
  onImported: (playlist: LocalPlaylist, result: ImportResult) => void
}

type Tab = 'csv' | 'server' | 'text'

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [tab, setTab] = useState<Tab>('csv')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [copiedMisses, setCopiedMisses] = useState(false)

  const [csvName, setCsvName] = useState('')
  const [csvText, setCsvText] = useState('')

  const [serverPlaylists, setServerPlaylists] = useState<PlaylistSummary[]>([])
  const [serverLoading, setServerLoading] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const [listName, setListName] = useState('')
  const [listText, setListText] = useState('')

  useEffect(() => {
    if (tab !== 'server') return
    let cancelled = false
    setServerLoading(true)
    setServerError(null)
    window.tosho
      .getPlaylists()
      .then((list) => {
        if (!cancelled) setServerPlaylists(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setServerError(reason instanceof Error ? reason.message : 'Could not load server playlists.')
      })
      .finally(() => {
        if (!cancelled) setServerLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab])

  function resetMessages(): void {
    setError(null)
    setResult(null)
    setCopiedMisses(false)
  }

  async function loadCsvFile(file: File): Promise<void> {
    resetMessages()
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv' && file.type !== 'text/plain') {
      setError('Choose a .csv file.')
      return
    }
    try {
      if (file.size > 3_000_000) {
        setError('That CSV file is too large. Use a file under 3 MB.')
        return
      }
      const text = await file.text()
      setCsvName(file.name)
      setCsvText(text)
    } catch {
      setError('Could not read that file.')
    }
  }

  async function handleCsv(): Promise<void> {
    if (busy) return
    resetMessages()
    if (!csvText.trim()) {
      setError('Choose a CSV file first.')
      return
    }
    setBusy(true)
    try {
      const imported = await window.tosho.importCsv(csvText, csvName)
      setResult(imported)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not import that CSV file.')
    } finally {
      setBusy(false)
    }
  }

  async function handleText(): Promise<void> {
    if (busy) return
    resetMessages()
    setBusy(true)
    try {
      const imported = await window.tosho.importTrackList(listText, listName)
      setResult(imported)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not import that list.')
    } finally {
      setBusy(false)
    }
  }

  async function handleServerImport(summary: PlaylistSummary): Promise<void> {
    if (busy) return
    resetMessages()
    setBusy(true)
    try {
      const detail = await window.tosho.getPlaylist(summary.id)
      const playlist = await window.tosho.saveLocalPlaylist({
        name: detail.playlist.name,
        description: detail.playlist.comment,
        kind: 'static',
        songs: detail.songs,
        rules: [],
        match: 'all',
        source: 'Navidrome / Feishin'
      })
      onImported(playlist, {
        playlist,
        matched: detail.songs.length,
        total: detail.songs.length,
        misses: []
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not import this playlist.')
    } finally {
      setBusy(false)
    }
  }

  async function copyMissingList(): Promise<void> {
    if (!result || result.misses.length === 0) return
    const ok = await copyText(result.misses.join('\n'))
    setCopiedMisses(ok)
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Import playlists"
      onClick={() => {
        if (!busy) onClose()
      }}
    >
      <div className="modal import-modal" onClick={(event) => event.stopPropagation()}>
        <header className="modal-head">
          <div>
            <p className="eyebrow">Playlists</p>
            <h2>Import music</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close import">
            <Icon name="close" size={19} />
          </button>
        </header>

        <div className="tab-row" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'csv'}
            className={`tab-btn${tab === 'csv' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('csv')
              resetMessages()
            }}
          >
            CSV file
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'server'}
            className={`tab-btn${tab === 'server' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('server')
              resetMessages()
            }}
          >
            Feishin / Navidrome
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'text'}
            className={`tab-btn${tab === 'text' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('text')
              resetMessages()
            }}
          >
            Text list
          </button>
        </div>

        {error && (
          <div className="form-error" role="alert">
            <Icon name="alert" size={17} />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="import-result">
            <div className="import-result-icon">
              <Icon name="check" size={24} />
            </div>
            <h3>{result.playlist.name}</h3>
            <p>
              Found {result.matched} of {result.total} songs on your server. The playlist has{' '}
              {result.playlist.songs.length} {result.playlist.songs.length === 1 ? 'song' : 'songs'}.
            </p>
            {result.misses.length > 0 && (
              <div className="import-misses">
                <div className="import-misses-head">
                  <strong>
                    {result.misses.length} {result.misses.length === 1 ? 'song is' : 'songs are'} not on your server
                  </strong>
                  <button type="button" className="btn-ghost btn-small" onClick={() => void copyMissingList()}>
                    {copiedMisses ? 'Copied' : 'Copy list'}
                  </button>
                </div>
                <ul className="import-misses-list">
                  {result.misses.map((miss, position) => (
                    <li key={`${miss}-${position}`}>{miss}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="import-result-actions">
              <button type="button" className="btn-primary" onClick={() => onImported(result.playlist, result)}>
                Open playlist
              </button>
              <button type="button" className="btn-ghost" onClick={resetMessages}>
                Import more
              </button>
            </div>
          </div>
        ) : tab === 'csv' ? (
          <div
            className="import-pane"
            onDragOver={(event) => {
              event.preventDefault()
            }}
            onDrop={(event) => {
              event.preventDefault()
              const file = event.dataTransfer.files?.[0]
              if (file) void loadCsvFile(file)
            }}
          >
            <p className="pane-note">
              Choose a CSV file with your songs. It needs a title column and an artist column, for
              example a playlist export from Spotify or Exportify. tosho matches each row with the
              songs already on your Navidrome server and adds the matches to a new playlist. Songs
              that are not on the server are listed after the import.
            </p>
            <div className="csv-picker">
              <label className="btn-ghost csv-pick-btn">
                <Icon name="import" size={17} />
                <span>{csvName ? 'Choose another CSV' : 'Choose CSV file'}</span>
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  className="visually-hidden"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void loadCsvFile(file)
                    event.target.value = ''
                  }}
                />
              </label>
              <span className="csv-file-name">{csvName || 'No file chosen. You can also drop a CSV here.'}</span>
            </div>
            <p className="setting-hint">
              Common columns such as Track Name, Track Title, Title, Artist Name(s), Artist, Album
              Name and Album are read automatically. A file with no header row uses the first
              column for the title and the second for the artist.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleCsv()}
              disabled={busy || !csvText.trim()}
            >
              {busy ? <Icon name="spinner" size={17} className="icon-spin" /> : <Icon name="import" size={17} />}
              <span>{busy ? 'Matching songs…' : 'Import CSV'}</span>
            </button>
          </div>
        ) : tab === 'server' ? (
          <div className="import-pane">
            <p className="pane-note">
              Playlists made in Navidrome or Feishin are stored on your Navidrome server. Choose one
              to copy it into tosho as a local playlist. Your original playlist is not changed.
            </p>
            {serverLoading ? (
              <div className="detail-loading" role="status">
                <Icon name="spinner" size={22} className="icon-spin" />
                <span>Loading server playlists…</span>
              </div>
            ) : serverError ? (
              <p className="form-error">{serverError}</p>
            ) : serverPlaylists.length === 0 ? (
              <p className="pane-note">No playlists were found on your server yet.</p>
            ) : (
              <div className="server-playlist-list">
                {serverPlaylists.map((summary) => (
                  <div className="server-playlist-row" key={summary.id}>
                    <div>
                      <span className="server-playlist-name">{summary.name}</span>
                      <span className="server-playlist-meta">
                        {summary.songCount} tracks{summary.owner ? ` · ${summary.owner}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost btn-small"
                      onClick={() => void handleServerImport(summary)}
                      disabled={busy}
                    >
                      Import
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="import-pane">
            <p className="pane-note">
              Paste one track per line as <strong>Title - Artist</strong>. You can also paste a JSON
              export with title and artist fields. tosho matches each line to your library.
            </p>
            <div className="field">
              <label htmlFor="import-name">Playlist name</label>
              <input
                id="import-name"
                type="text"
                placeholder="My imported playlist"
                value={listName}
                onChange={(event) => setListName(event.target.value)}
                disabled={busy}
              />
            </div>
            <div className="field">
              <label htmlFor="import-text">Track list</label>
              <textarea
                id="import-text"
                rows={7}
                placeholder={'Accidents - Alexisonfire\nNeon Moon - Brooks & Dunn'}
                value={listText}
                onChange={(event) => setListText(event.target.value)}
                disabled={busy}
              />
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleText()}
              disabled={busy || !listText.trim()}
            >
              {busy ? <Icon name="spinner" size={17} className="icon-spin" /> : <Icon name="import" size={17} />}
              <span>{busy ? 'Matching tracks…' : 'Import list'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
