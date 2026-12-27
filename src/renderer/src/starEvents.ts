
interface StarChange {
  id: string
  starred: boolean
}

export function emitStarChanged(id: string, starred: boolean): void {
  window.dispatchEvent(
    new CustomEvent<StarChange>('tosho:star-changed', { detail: { id, starred } })
  )
}

export function onStarChanged(listener: (id: string, starred: boolean) => void): () => void {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<StarChange>).detail
    if (detail && typeof detail.id === 'string') listener(detail.id, Boolean(detail.starred))
  }
  window.addEventListener('tosho:star-changed', handler)
  return () => window.removeEventListener('tosho:star-changed', handler)
}
