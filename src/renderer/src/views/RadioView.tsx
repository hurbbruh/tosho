import { useEffect, useState } from 'react'
import type { RadioStation } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { formatCount } from '../format'

interface RadioViewProps {
  onPlayStation: (station: RadioStation) => void
  currentSongId: string | null
  isPlaying: boolean
}

export function RadioView({ onPlayStation, currentSongId, isPlaying }: RadioViewProps) {
  const [stations, setStations] = useState<RadioStation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    window.tosho
      .getRadioStations()
      .then((list) => {
        if (!cancelled) setStations(list)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load radio stations.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  return (
    <section className="page" aria-labelledby="radio-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">My Library</p>
          <h1 id="radio-title">Radio Stations</h1>
          <p className="page-subtitle">
            {loading
              ? 'Loading radio stations…'
              : error
                ? 'Radio stations could not be loaded.'
                : stations.length > 0
                  ? `${formatCount(stations.length, 'station')} from your Navidrome server`
                  : 'Internet radio stations from your Navidrome server'}
          </p>
        </div>
      </header>

      {loading ? (
        <div className="detail-loading" role="status">
          <Icon name="spinner" size={24} className="icon-spin" />
          <span>Loading radio stations…</span>
        </div>
      ) : error ? (
        <StatePanel
          tone="error"
          title="Could not load radio stations"
          message={error}
          actionLabel="Try again"
          onAction={() => setReloadKey((value) => value + 1)}
        />
      ) : stations.length === 0 ? (
        <StatePanel
          title="No radio stations yet"
          message="Add internet radio stations in Navidrome. They will show up here. Radio streams play live and cannot be installed for offline use."
        />
      ) : (
        <div className="folder-list">
          {stations.map((station) => {
            const isCurrent = currentSongId === `radio-${station.id}`
            return (
              <div className={`radio-row${isCurrent ? ' is-current' : ''}`} key={station.id}>
                <span className="radio-icon">
                  <Icon name="radio" size={20} />
                </span>
                <span className="folder-main">
                  <span className="folder-title">
                    {station.name}
                    {isCurrent && isPlaying ? ' · Live now' : ''}
                  </span>
                  <span className="folder-sub">{station.homePageUrl ?? station.streamUrl}</span>
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => onPlayStation(station)}
                >
                  <Icon name="play" size={15} />
                  <span>{isCurrent && isPlaying ? 'Restart' : 'Play live'}</span>
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
