export function announce(text: string): void {
  if (!text) return
  window.dispatchEvent(new CustomEvent<string>('tosho:announce', { detail: text }))
}
