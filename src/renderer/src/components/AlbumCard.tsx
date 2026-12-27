import { memo } from 'react'
import type { Album } from '../../../shared/types'
import { Cover } from './Cover'

interface AlbumCardProps {
  album: Album
  onOpen: (id: string) => void
}

function AlbumCardBase({ album, onOpen }: AlbumCardProps) {
  const meta = [album.artist, album.year].filter(Boolean).join(' · ')

  return (
    <button type="button" className="album-card" onClick={() => onOpen(album.id)}>
      <span className="album-art-wrap">
        <Cover id={album.coverArt} className="album-art" alt={`${album.name} cover`} />
      </span>
      <span className="album-name">{album.name}</span>
      <span className="album-meta">{meta}</span>
    </button>
  )
}

export const AlbumCard = memo(AlbumCardBase)
