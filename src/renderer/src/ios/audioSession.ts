export type SystemAudioState = 'active' | 'inactive' | 'interrupted'

export interface AudioSessionEvent {
  phase?: 'began' | 'ended'
  shouldResume?: boolean
  route?: boolean
  kind?: string
}

export interface AudioSessionHandlers {
  onInterruption: (event: AudioSessionEvent) => void
  onRouteLost: () => void
}

interface ListenerHandle {
  remove: () => Promise<void>
}

interface AudioSessionNativePlugin {
  addListener(eventName: string, listener: (data: AudioSessionEvent) => void): Promise<ListenerHandle>
}

interface SystemAudioSession {
  type: string
  readonly state: SystemAudioState
  addEventListener(name: 'statechange', listener: () => void): void
  removeEventListener(name: 'statechange', listener: () => void): void
}

function systemAudioSession(): SystemAudioSession | null {
  const nav = navigator as Navigator & { audioSession?: SystemAudioSession }
  return nav.audioSession ?? null
}

export function systemAudioState(): SystemAudioState | null {
  return systemAudioSession()?.state ?? null
}

export function startSystemAudioSession(onState: (state: SystemAudioState) => void): () => void {
  const session = systemAudioSession()
  if (!session) return () => undefined
  try {
    session.type = 'playback'
  } catch {
  }
  const listener = (): void => onState(session.state)
  session.addEventListener('statechange', listener)
  return () => session.removeEventListener('statechange', listener)
}

export async function listenAudioSession(handlers: AudioSessionHandlers): Promise<() => void> {
  const { registerPlugin } = await import('@capacitor/core')
  const plugin = registerPlugin<AudioSessionNativePlugin>('AudioSessionPlugin')
  const handles: ListenerHandle[] = []
  handles.push(await plugin.addListener('interruption', handlers.onInterruption))
  handles.push(await plugin.addListener('routeLost', handlers.onRouteLost))
  return () => {
    for (const handle of handles) void handle.remove()
  }
}
