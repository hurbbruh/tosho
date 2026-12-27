import { useEffect, useState } from 'react'
import { coverArtUrl } from '../format'
import { Icon } from './Icon'

interface CoverProps {
  id?: string | null
  src?: string | null
  alt?: string
  className?: string
  size?: number
}

export function Cover({ id, src, alt = '', className, size = 600 }: CoverProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [id, src, size])

  const classes = ['cover', className].filter(Boolean).join(' ')
  const source = src || (id ? coverArtUrl(id, size) : null)

  if (!source || failed) {
    return (
      <div
        className={`${classes} cover-fallback`}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <Icon name="music" />
      </div>
    )
  }

  return (
    <img
      className={classes}
      src={source}
      alt={alt}
      loading={className?.includes('track-cover') ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}
