let ids = new Set<string>()
let loading: Promise<Set<string>> | null = null
let generation = 0
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

export function loadInstalled(force = false): Promise<Set<string>> {
  if (loading && !force) return loading
  const ticket = ++generation
  const request = window.tosho
    .getInstalled()
    .then((items) => {
      if (ticket === generation) {
        ids = new Set(items.map((item) => item.songId))
        notify()
      }
      return ids
    })
    .catch(() => {
      if (ticket === generation) loading = null
      return ids
    })
  loading = request
  return request
}

export function refreshInstalled(): Promise<Set<string>> {
  return loadInstalled(true)
}

export function isSongInstalled(id: string): boolean {
  return ids.has(id)
}

export function getInstalledIds(): Set<string> {
  return new Set(ids)
}

export function subscribeInstalled(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

window.addEventListener('tosho:installed-changed', () => {
  void refreshInstalled()
})
