import { useEffect, useState } from 'react'

interface WitchCauldronProps {
  className?: string
  bubbling?: boolean
}

const REST_AFTER_MS = 4 * 60 * 1000

export function WitchCauldron({ className, bubbling = true }: WitchCauldronProps) {
  const [resting, setResting] = useState(false)

  useEffect(() => {
    let timer = 0
    const schedule = (): void => {
      setResting(false)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setResting(true), REST_AFTER_MS)
    }
    schedule()
    window.addEventListener('pointerdown', schedule)
    window.addEventListener('keydown', schedule)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', schedule)
      window.removeEventListener('keydown', schedule)
    }
  }, [])

  const classes = ['witch-cauldron', bubbling ? '' : 'is-still', resting ? 'is-resting' : '', className ?? '']
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} aria-hidden="true">
      <svg viewBox="0 0 360 280" focusable="false">
        <g className="cauldron-steam">
          <path className="steam s1" d="M138 92 C118 66 158 54 140 26 C130 10 144 4 150 12" />
          <path className="steam s2" d="M182 88 C168 58 206 46 188 18 C180 6 194 0 200 8" />
          <path className="steam s3" d="M222 94 C206 70 244 58 228 32 C220 20 232 12 238 20" />
        </g>
        <ellipse className="cauldron-glow" cx="180" cy="218" rx="140" ry="30" />
        <g className="cauldron-sparks">
          <path className="spark p1" d="M74 132 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" />
          <path className="spark p2" d="M284 124 l2.4 6.4 6.4 2.4 -6.4 2.4 -2.4 6.4 -2.4 -6.4 -6.4 -2.4 6.4 -2.4z" />
          <path className="spark p3" d="M118 56 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2z" />
          <path className="spark p4" d="M252 48 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2z" />
          <circle className="ember e1" cx="92" cy="96" r="2.4" />
          <circle className="ember e2" cx="262" cy="92" r="2" />
          <circle className="ember e3" cx="212" cy="40" r="1.8" />
        </g>
        <ellipse className="cauldron-ground" cx="180" cy="252" rx="112" ry="14" />
        <path className="cauldron-leg" d="M112 214 l-20 34 22 6 16 -34z" />
        <path className="cauldron-leg" d="M248 214 l20 34 -22 6 -16 -34z" />
        <path className="cauldron-body" d="M78 152 C80 214 116 246 180 246 C244 246 280 214 282 152z" />
        <path className="cauldron-shade" d="M236 156 C244 196 224 226 188 242 C238 240 276 212 280 156z" />
        <path className="cauldron-band" d="M83 158 C120 176 240 176 277 158" />
        <g className="cauldron-face">
          <path className="face-eye" d="M148 196 l10 7 -10 7z" />
          <path className="face-eye" d="M212 196 l-10 7 10 7z" />
          <path className="face-smile" d="M160 218 C172 227 188 227 200 218" />
        </g>
        <ellipse className="cauldron-rim-back" cx="180" cy="152" rx="104" ry="26" />
        <path className="cauldron-rim-edge" d="M76 152 C76 168 122 180 180 180 C238 180 284 168 284 152" />
        <ellipse className="cauldron-brew" cx="180" cy="151" rx="100" ry="26" />
        <path className="cauldron-brew-shine" d="M112 146 C134 134 196 131 240 138" />
        <g className="cauldron-bubbles">
          <circle className="bubble b1" cx="146" cy="150" r="9" />
          <circle className="bubble b2" cx="182" cy="144" r="12" />
          <circle className="bubble b3" cx="216" cy="152" r="7" />
          <circle className="bubble b4" cx="164" cy="158" r="5" />
          <circle className="bubble b5" cx="200" cy="160" r="4.5" />
        </g>
        <path className="cauldron-rim" d="M76 152 C76 138 122 126 180 126 C238 126 284 138 284 152" />
      </svg>
    </div>
  )
}
