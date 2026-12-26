import type { ReactNode } from 'react'

export type ToshoMascotMood = 'idle' | 'playing' | 'paused'

interface ToshoMascotProps {
  size?: number
  mood?: ToshoMascotMood
  pattern?: string
  className?: string
}

const PATTERNS = new Set(['stripes', 'patches', 'tuxedo', 'sparkle', 'solid'])

function cleanPattern(value: string | undefined): string {
  return value && PATTERNS.has(value) ? value : 'solid'
}

function notes(size: number): ReactNode {
  return (
    <g className="tm-note" transform={`translate(${size * 0.82} ${size * 0.06})`}>
      <ellipse cx="0" cy="14" rx="3.6" ry="2.8" transform="rotate(-18 0 14)" />
      <rect x="2.2" y="-2" width="2" height="16" rx="1" />
      <path d="M2.2 -2 C6.5 -2 10 1 10 5.5 C7.6 2.6 5 2 3.4 2 Z" />
      <g transform="translate(15 -6) scale(0.72)">
        <ellipse cx="0" cy="14" rx="3.6" ry="2.8" transform="rotate(-18 0 14)" />
        <rect x="2.2" y="-2" width="2" height="16" rx="1" />
        <path d="M2.2 -2 C6.5 -2 10 1 10 5.5 C7.6 2.6 5 2 3.4 2 Z" />
      </g>
    </g>
  )
}

function star(x: number, y: number, r: number, key: string): ReactNode {
  const d = `M0 ${-r} L${r * 0.28} ${-r * 0.28} L${r} 0 L${r * 0.28} ${r * 0.28} L0 ${r} L${-r * 0.28} ${r * 0.28} L${-r} 0 L${-r * 0.28} ${-r * 0.28} Z`
  return <path key={key} className="tm-accent" d={d} transform={`translate(${x} ${y})`} />
}

export function ToshoMascot({ size = 140, mood = 'idle', pattern, className }: ToshoMascotProps) {
  const coat = cleanPattern(pattern)
  const tier = size <= 56 ? 'icon' : size < 120 ? 'bust' : 'full'
  const rootClass = ['tosho-mascot', `is-${tier}`, `mood-${mood}`, `pattern-${coat}`, className]
    .filter(Boolean)
    .join(' ')
  const label = { 'aria-hidden': true as const, focusable: 'false' as const }

  if (tier === 'icon') {
    return (
      <svg className={rootClass} width={size} height={size} viewBox="0 0 48 48" {...label}>
        <path className="tm-fur tm-outline" d="M11 25 L2 16 L10 34 Z" />
        <path className="tm-fur tm-outline" d="M37 25 L46 16 L38 34 Z" />
        <ellipse className="tm-fur tm-outline" cx="24" cy="32" rx="15" ry="12" />
        <g transform="rotate(-9 24 25)">
          <path className="tm-hat tm-outline" d="M10 22 C14 9 18 4 22 3 C26 1 31 2 35 6 C32 5 29 5 27 6 C32 9 36 14 38 22 Z" />
          <path className="tm-brim tm-outline" d="M6 22 C14 26 34 26 42 22 C43 26 38 28.5 24 28.8 C10 28.5 5 26 6 22 Z" />
          <path className="tm-accent" d="M11.5 18.5 C17 20.5 31 20.5 36.5 18.5 L37.5 22 C31 24 17 24 10.5 22 Z" />
        </g>
        <ellipse className="tm-eye" cx="18.5" cy="33" rx="3.6" ry="4" />
        <ellipse className="tm-eye" cx="29.5" cy="33" rx="3.6" ry="4" />
        <ellipse className="tm-pupil" cx="18.5" cy="33" rx="1.3" ry="2.6" />
        <ellipse className="tm-pupil" cx="29.5" cy="33" rx="1.3" ry="2.6" />
        <path className="tm-nose" d="M22.6 38 L25.4 38 L24 40 Z" />
      </svg>
    )
  }

  if (tier === 'bust') {
    const paused = mood === 'paused'
    return (
      <svg className={rootClass} width={size} height={size} viewBox="0 0 96 96" {...label}>
        <path className="tm-fur tm-outline" d="M36 36 L26 11 L52 24 Z" />
        <path className="tm-fur tm-outline" d="M60 36 L70 11 L44 24 Z" />
        <path className="tm-ear-inner" d="M37 32 L31 18 L45 25 Z" />
        <path className="tm-ear-inner" d="M59 32 L65 18 L51 25 Z" />
        <ellipse className="tm-fur tm-outline" cx="48" cy="47" rx="27" ry="23" />
        <g transform="rotate(-9 48 30)">
          <path className="tm-hat tm-outline" d="M21 29 C29 11 36 4 44 3 C50 0 58 1 65 7 C60 6 56 6 53 8 C62 12 69 19 75 29 C62 32 34 32 21 29 Z" />
          <path className="tm-brim tm-outline" d="M16 28 C31 33 65 33 80 28 C81 32 77 35 72 36 C59 39 37 39 24 36 C19 35 15 32 16 28 Z" />
          <path className="tm-accent" d="M25 24.5 C37 27.5 59 27.5 71 24.5 L72.5 29.5 C59 32.5 37 32.5 23.5 29.5 Z" />
          <circle className="tm-charm" cx="48" cy="29.5" r="3.2" />
          <circle className="tm-accent" cx="49.4" cy="28.3" r="2.6" />
        </g>
        {paused ? (
          <>
            <ellipse className="tm-eye" cx="39" cy="50" rx="7.5" ry="5.4" />
            <ellipse className="tm-eye" cx="57" cy="50" rx="7.5" ry="5.4" />
            <ellipse className="tm-pupil" cx="39" cy="50.5" rx="2.4" ry="4.2" />
            <ellipse className="tm-pupil" cx="57" cy="50.5" rx="2.4" ry="4.2" />
            <path className="tm-line" strokeWidth={2.2} d="M31.5 45.5 Q39 43.5 46.5 45.5" />
            <path className="tm-line" strokeWidth={2.2} d="M49.5 45.5 Q57 43.5 64.5 45.5" />
          </>
        ) : (
          <>
            <ellipse className="tm-eye" cx="39" cy="48" rx="7.5" ry="8.2" />
            <ellipse className="tm-eye" cx="57" cy="48" rx="7.5" ry="8.2" />
            <ellipse className="tm-pupil" cx="39" cy="48" rx="2.4" ry="5.8" />
            <ellipse className="tm-pupil" cx="57" cy="48" rx="2.4" ry="5.8" />
            <circle cx="36.4" cy="44.6" r="1.8" fill="#ffffff" opacity="0.85" />
            <circle cx="54.4" cy="44.6" r="1.8" fill="#ffffff" opacity="0.85" />
          </>
        )}
        <path className="tm-nose" d="M44.5 58 L51.5 58 L48 62 Z" />
        {paused ? (
          <path className="tm-line" strokeWidth={2} d="M44 65 L52 65" />
        ) : (
          <path className="tm-line" strokeWidth={2} d="M48 62 Q44 66 40.5 63 M48 62 Q52 66 55.5 63" />
        )}
        {coat === 'sparkle' && (
          <>
            {star(84, 14, 4, 's1')}
            {star(14, 44, 3, 's2')}
          </>
        )}
        {mood === 'playing' && notes(96)}
      </svg>
    )
  }

  const paused = mood === 'paused'
  return (
    <svg className={rootClass} width={size} height={size} viewBox="0 0 160 160" {...label}>
      <ellipse cx="80" cy="150" rx="44" ry="6" fill="#000000" opacity="0.25" />
      <path
        className="tm-fur tm-outline"
        d="M112 138 C142 146 154 118 136 104 C128 98 119 104 124 113"
        fill="none"
        strokeWidth="11"
        strokeLinecap="round"
      />
      {coat === 'stripes' && (
        <>
          <path className="tm-stripe" d="M136 143 L145 137" />
          <path className="tm-stripe" d="M146 124 L152 113" />
        </>
      )}
      {coat === 'patches' && (
        <path className="tm-patch" d="M120 130 C126 124 136 126 138 134 C134 142 124 140 120 130 Z" />
      )}

      <path
        className="tm-fur tm-outline"
        d="M80 62 C58 62 47 86 45 112 C43 131 54 146 75 146 L93 146 C115 146 123 131 121 112 C119 86 106 62 80 62 Z"
      />
      <ellipse cx="66" cy="92" rx="12" ry="20" fill="#ffffff" opacity="0.08" />
      <ellipse className="tm-bib" cx="80" cy="116" rx="18" ry="24" />
      {coat === 'patches' && (
        <path className="tm-patch" d="M98 120 C104 112 115 116 114 128 C110 137 100 133 98 120 Z" />
      )}
      {coat === 'stripes' && (
        <>
          <path className="tm-stripe" d="M54 98 C62 102 67 108 69 114" />
          <path className="tm-stripe" d="M52 115 C60 119 64 125 65 131" />
          <path className="tm-stripe" d="M107 97 C100 101 95 108 93 114" />
        </>
      )}

      <ellipse className="tm-paw tm-outline" cx="66" cy="145" rx="10" ry="5.5" />
      <ellipse className="tm-paw tm-outline" cx="94" cy="145" rx="10" ry="5.5" />

      <path className="tm-fur tm-outline" d="M50 46 L34 20 L70 32 Z" />
      <path className="tm-fur tm-outline" d="M110 46 L126 20 L90 32 Z" />
      <path className="tm-ear-inner" d="M52 42 L41 26 L62 34 Z" />
      <path className="tm-ear-inner" d="M108 42 L119 26 L98 34 Z" />

      <ellipse className="tm-fur tm-outline" cx="80" cy="62" rx="35" ry="29" />

      {paused ? (
        <>
          <ellipse className="tm-eye" cx="67" cy="66" rx="8" ry="5.6" />
          <ellipse className="tm-eye" cx="93" cy="66" rx="8" ry="5.6" />
          <ellipse className="tm-pupil" cx="67" cy="66.5" rx="2.7" ry="4.4" />
          <ellipse className="tm-pupil" cx="93" cy="66.5" rx="2.7" ry="4.4" />
          <path className="tm-line" strokeWidth={2.4} d="M58 61.5 Q67 59 76 61.5" />
          <path className="tm-line" strokeWidth={2.4} d="M84 61.5 Q93 59 102 61.5" />
        </>
      ) : (
        <>
          <ellipse className="tm-eye" cx="67" cy="64" rx="8" ry="9" />
          <ellipse className="tm-eye" cx="93" cy="64" rx="8" ry="9" />
          <ellipse className="tm-pupil" cx="67" cy="64" rx="2.7" ry="6.5" />
          <ellipse className="tm-pupil" cx="93" cy="64" rx="2.7" ry="6.5" />
          <circle cx="64" cy="60" r="2.1" fill="#ffffff" opacity="0.9" />
          <circle cx="90" cy="60" r="2.1" fill="#ffffff" opacity="0.9" />
        </>
      )}

      <path className="tm-nose" d="M75.5 74 L84.5 74 L80 78.5 Z" />
      {paused ? (
        <path className="tm-line" strokeWidth={2.2} d="M74 83 L86 83" />
      ) : mood === 'playing' ? (
        <path className="tm-line" strokeWidth={2.2} d="M74.5 81 Q80 87.5 85.5 81" />
      ) : (
        <path className="tm-line" strokeWidth={2.2} d="M80 78.5 Q76 83 71.5 79.5 M80 78.5 Q84 83 88.5 79.5" />
      )}

      <path className="tm-whisker" d="M54 70 L36 67 M54 76 L37 80 M106 70 L124 67 M106 76 L123 80" />

      <g transform="rotate(-9 80 40)">
        <path className="tm-hat tm-outline" d="M46 38 C56 14 66 6 76 5 C84 2 94 3 104 12 C96 10 90 10 86 13 C98 18 108 26 114 38 C98 42 62 42 46 38 Z" />
        <path className="tm-brim tm-outline" d="M36 37 C56 43 104 43 124 37 C125 42 121 46 116 47 C98 51 62 51 44 47 C39 46 35 42 36 37 Z" />
        <path className="tm-accent" d="M47 34 C64 38 96 38 113 34 L115 40 C96 44 64 44 45 40 Z" />
        <circle className="tm-charm" cx="80" cy="40" r="4.4" />
        <circle className="tm-hat" cx="82" cy="38.6" r="3.4" />
      </g>

      {coat === 'sparkle' && (
        <>
          {star(130, 22, 5, 's1')}
          {star(143, 40, 3.4, 's2')}
          {star(24, 88, 3.6, 's3')}
        </>
      )}
      {coat === 'patches' && (
        <path className="tm-patch" d="M40 36 C48 32 55 34 57 40 C52 46 43 44 40 36 Z" />
      )}
      {mood === 'playing' && notes(160)}
    </svg>
  )
}
