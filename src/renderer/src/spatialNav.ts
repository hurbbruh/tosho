import { announce } from './a11y'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export type ArrowDirection = 'up' | 'down' | 'left' | 'right'

function labelFor(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')
  if (aria) return aria
  const title = el.getAttribute('title')
  if (title) return title
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (text) return text.slice(0, 80)
  return el.tagName.toLowerCase()
}

function collectFocusable(scope: ParentNode): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.closest('[hidden], .black-cat, .skip-link, [aria-hidden="true"]')) return false
    const style = window.getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') return false
    const rect = el.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return false
    if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) return false
    if (el.closest('.popover') && !el.closest('.popover')!.getClientRects().length) return false
    return true
  })
}

export function moveFocusByArrow(direction: ArrowDirection): boolean {
  const modal = document.querySelector<HTMLElement>('.modal-backdrop')
  const scope: ParentNode = modal ?? document
  const items = collectFocusable(scope)
  if (items.length === 0) return false

  const active = document.activeElement as HTMLElement | null
  const current = active && items.includes(active) ? active : null

  if (!current) {
    let target: HTMLElement | undefined
    if (direction === 'down') target = items[0]
    else if (direction === 'up') target = items[items.length - 1]
    else if (direction === 'right') target = items[0]
    else target = items[items.length - 1]
    if (!target) return false
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    announce(labelFor(target))
    return true
  }

  const from = current.getBoundingClientRect()
  const cx = from.left + from.width / 2
  const cy = from.top + from.height / 2

  let best: HTMLElement | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (const el of items) {
    if (el === current) continue
    if (current.contains(el) || el.contains(current)) continue
    const rect = el.getBoundingClientRect()
    const ex = rect.left + rect.width / 2
    const ey = rect.top + rect.height / 2
    const dx = ex - cx
    const dy = ey - cy
    let primary: number
    let perp: number
    if (direction === 'right') {
      if (dx <= 4) continue
      primary = dx
      perp = Math.abs(dy)
    } else if (direction === 'left') {
      if (dx >= -4) continue
      primary = -dx
      perp = Math.abs(dy)
    } else if (direction === 'down') {
      if (dy <= 4) continue
      primary = dy
      perp = Math.abs(dx)
    } else {
      if (dy >= -4) continue
      primary = -dy
      perp = Math.abs(dx)
    }
    const score = primary + perp * 2.4
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  }

  if (!best) return false
  best.focus({ preventScroll: true })
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  announce(labelFor(best))
  return true
}
