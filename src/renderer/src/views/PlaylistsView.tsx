import { Icon } from '../components/Icon'
import { StatePanel } from '../components/StatePanel'
import { playlistCoverUrl } from '../format'

export interface PlaylistListEntry {
  key: string
  local: boolean
  id: string
  name: string
  coverArt: string | null
  kind: 'static' | 'smart' | 'server'
  count: string | number
}

interface PlaylistsViewProps {
  playlists: PlaylistListEntry[]
  onOpen: (id: string, local: boolean) => void
  onNew: () => void
}

export function PlaylistsView({ playlists, onOpen, onNew }: PlaylistsViewProps) {
  return (
    <section className="page playlists-page" aria-labelledby="playlists-title">
      <header className="page-head">
        <div>
          <p className="eyebrow">Library</p>
          <h1 id="playlists-title">Playlists</h1>
          <p className="page-subtitle">
            {playlists.length === 0
              ? 'No playlists yet.'
              : `${playlists.length} ${playlists.length === 1 ? 'playlist' : 'playlists'} from this device and your Navidrome server.`}
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onNew}>
          <Icon name="plus" size={18} />
          <span>New playlist</span>
        </button>
      </header>

      {playlists.length === 0 ? (
        <StatePanel
          title="No playlists yet"
          message="Tap New playlist to make one, or make playlists on your Navidrome server. They show up here."
          actionLabel="New playlist"
          onAction={onNew}
        />
      ) : (
        <div className="playlist-grid">
          {playlists.map((playlist) => (
            <button
              key={playlist.key}
              type="button"
              className="playlist-card"
              onClick={() => onOpen(playlist.id, playlist.local)}
              title={playlist.local ? playlist.name : `${playlist.name} (server playlist)`}
            >
              {playlist.coverArt ? (
                <img className="playlist-card-cover" src={playlistCoverUrl(playlist.coverArt)} alt="" draggable={false} />
              ) : (
                <span className="playlist-card-cover playlist-card-fallback">
                  <Icon name={playlist.kind === 'smart' ? 'smart' : 'playlist'} size={28} />
                </span>
              )}
              <span className="playlist-card-name">{playlist.name}</span>
              <span className="playlist-card-meta">
                {playlist.kind === 'smart' ? 'Smart playlist' : `${playlist.count} ${playlist.count === 1 ? 'track' : 'tracks'}`}
                {playlist.local ? '' : ' · Server'}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
