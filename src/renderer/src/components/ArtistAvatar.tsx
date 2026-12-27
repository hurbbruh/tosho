import { useEffect, useState } from 'react'
import type { Artist } from '../../../shared/types'
import { coverArtUrl, initials } from '../format'

interface ArtistAvatarProps {
  artist: Pick<Artist, 'name' | 'coverArt'>
  className?: string
}

export function ArtistAvatar({ artist, className }: ArtistAvatarProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [artist.coverArt])

  const classes = ['artist-avatar', className].filter(Boolean).join(' ')

  if (!artist.coverArt || failed) {
    return (
      <div className={`${classes} artist-avatar-fallback`} aria-hidden="true">
        <span>{initials(artist.name)}</span>
      </div>
    )
  }

  return (
    <img
      className={classes}
      src={coverArtUrl(artist.coverArt, 400)}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}
