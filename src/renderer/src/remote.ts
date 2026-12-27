const lastRun = new Map<string, number>()

export function runRemote(action: string, work: () => void, windowMs = 300): void {
  const now = Date.now()
  const previous = lastRun.get(action) ?? 0
  if (now - previous < windowMs) return
  lastRun.set(action, now)
  work()
}
