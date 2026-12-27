import type { ReactElement } from 'react'

export type IconName =
  | 'play'
  | 'pause'
  | 'next'
  | 'previous'
  | 'albums'
  | 'artists'
  | 'logout'
  | 'back'
  | 'music'
  | 'volume'
  | 'spinner'
  | 'alert'
  | 'home'
  | 'heart'
  | 'tracks'
  | 'genres'
  | 'folders'
  | 'radio'
  | 'playlist'
  | 'plus'
  | 'import'
  | 'settings'
  | 'shuffle'
  | 'queue'
  | 'lyrics'
  | 'sleep'
  | 'visualizer'
  | 'download'
  | 'trash'
  | 'close'
  | 'check'
  | 'sparkles'
  | 'smart'
  | 'star'
  | 'search'
  | 'backup'
  | 'legal'
  | 'edit'
  | 'up'
  | 'down'
  | 'loop'
  | 'pin'
  | 'sliders'
  | 'podcast'
  | 'cast'
  | 'mini'
  | 'more'
  | 'tv'
  | 'speaker'
  | 'headphones'
  | 'bluetooth'
  | 'phone'
  | 'computer'

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

export function Icon({ name, size = 20, className }: IconProps): ReactElement {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true,
    focusable: false,
    className: className ? `icon ${className}` : 'icon'
  } as const

  const stroke = {
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const
  }

  switch (name) {
    case 'play':
      return (
        <svg {...props}>
          <path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )
    case 'pause':
      return (
        <svg {...props}>
          <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
          <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
        </svg>
      )
    case 'next':
      return (
        <svg {...props}>
          <path d="M6 6.2v11.6L15 12 6 6.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M18 5.5v13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'previous':
      return (
        <svg {...props}>
          <path d="M18 6.2v11.6L9 12l9-5.8Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M6 5.5v13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'albums':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" {...stroke} />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" />
          <path d="M12 3a9 9 0 0 1 9 9" {...stroke} opacity="0.45" />
        </svg>
      )
    case 'artists':
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" {...stroke} />
          <path d="M4.2 20c.6-4 3.8-6.4 7.8-6.4s7.2 2.4 7.8 6.4" {...stroke} />
        </svg>
      )
    case 'logout':
      return (
        <svg {...props}>
          <path d="M10 5H6.5A2.5 2.5 0 0 0 4 7.5v9A2.5 2.5 0 0 0 6.5 19H10" {...stroke} />
          <path d="M15 8l4 4-4 4M9 12h10" {...stroke} />
        </svg>
      )
    case 'back':
      return (
        <svg {...props}>
          <path d="M19 12H5M11 6l-6 6 6 6" {...stroke} strokeWidth="1.9" />
        </svg>
      )
    case 'music':
      return (
        <svg {...props}>
          <path d="M9 17.5V6l10-2v11.5" {...stroke} />
          <ellipse cx="6.5" cy="17.5" rx="2.8" ry="2.2" fill="currentColor" />
          <ellipse cx="16.5" cy="15.5" rx="2.8" ry="2.2" fill="currentColor" />
        </svg>
      )
    case 'volume':
      return (
        <svg {...props}>
          <path d="M4 9.8v4.4h3.4l4.6 3.8V6L7.4 9.8H4Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.4a8 8 0 0 1 0 11.2" {...stroke} />
        </svg>
      )
    case 'spinner':
      return (
        <svg {...props}>
          <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )
    case 'alert':
      return (
        <svg {...props}>
          <path d="M12 4.2 21 19.5H3L12 4.2Z" {...stroke} />
          <path d="M12 9.5v4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="16.8" r="1.1" fill="currentColor" />
        </svg>
      )
    case 'home':
      return (
        <svg {...props}>
          <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9.5Z" {...stroke} />
        </svg>
      )
    case 'heart':
      return (
        <svg {...props}>
          <path d="M12 20s-7.2-4.4-8.6-9A4.6 4.6 0 0 1 12 7.4 4.6 4.6 0 0 1 20.6 11c-1.4 4.6-8.6 9-8.6 9Z" {...stroke} />
        </svg>
      )
    case 'tracks':
      return (
        <svg {...props}>
          <path d="M4 7h10M4 12h10M4 17h7" {...stroke} />
          <path d="M18 16.5V7l3-1v9.5" {...stroke} />
          <circle cx="16.5" cy="16.7" r="1.8" fill="currentColor" />
        </svg>
      )
    case 'genres':
      return (
        <svg {...props}>
          <path d="M4 5.5h7v5H4zM13 5.5h7v5h-7zM4 13h7v5H4zM13 13h7v5h-7z" {...stroke} />
        </svg>
      )
    case 'folders':
      return (
        <svg {...props}>
          <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z" {...stroke} />
        </svg>
      )
    case 'radio':
      return (
        <svg {...props}>
          <rect x="3.5" y="8" width="17" height="11.5" rx="2" {...stroke} />
          <path d="m7 8 10-4" {...stroke} />
          <circle cx="8" cy="13.8" r="2.2" {...stroke} />
          <path d="M13 12h4.5M13 15.5h3" {...stroke} />
        </svg>
      )
    case 'playlist':
      return (
        <svg {...props}>
          <path d="M4 6.5h11M4 11h11M4 15.5h6" {...stroke} />
          <path d="M17 15.5V7l3-1v8.5" {...stroke} />
          <circle cx="15.5" cy="15.7" r="1.8" fill="currentColor" />
        </svg>
      )
    case 'plus':
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" {...stroke} strokeWidth="2" />
        </svg>
      )
    case 'import':
      return (
        <svg {...props}>
          <path d="M12 4v10M8 10.5l4 4 4-4" {...stroke} />
          <path d="M4.5 17.5v1.5a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-1.5" {...stroke} />
        </svg>
      )
    case 'download':
      return (
        <svg {...props}>
          <path d="M12 4v11M7.5 11l4.5 4.5L16.5 11" {...stroke} />
          <path d="M4.5 19.5h15" {...stroke} />
        </svg>
      )
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" {...stroke} />
          <path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l1.8-1.4-1.8-3.1-2.2.9a7.4 7.4 0 0 0-2.6-1.5L14.2 3h-4.4l-.4 2.4A7.4 7.4 0 0 0 6.8 6.9l-2.2-.9-1.8 3.1 1.8 1.4a7.7 7.7 0 0 0 0 3l-1.8 1.4 1.8 3.1 2.2-.9a7.4 7.4 0 0 0 2.6 1.5l.4 2.4h4.4l.4-2.4a7.4 7.4 0 0 0 2.6-1.5l2.2.9 1.8-3.1-1.8-1.4Z" {...stroke} />
        </svg>
      )
    case 'shuffle':
      return (
        <svg {...props}>
          <path d="M3.5 7h3.2c3.8 0 5.8 10 10.1 10h3.2M17 14l3 3-3 3" {...stroke} />
          <path d="M3.5 17h3.2c1.3 0 2.5-1.1 3.7-2.6M13.9 9.4C15.1 8.1 16.3 7 17.8 7h2.5M17 4l3 3-3 3" {...stroke} />
        </svg>
      )
    case 'queue':
      return (
        <svg {...props}>
          <path d="M4 6.5h11M4 11h11M4 15.5h7" {...stroke} />
          <path d="M16 13v6l4-3-4-3Z" fill="currentColor" />
        </svg>
      )
    case 'lyrics':
      return (
        <svg {...props}>
          <rect x="9" y="3" width="6" height="11" rx="3" {...stroke} />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0" {...stroke} />
          <path d="M12 17.5V21" {...stroke} />
          <path d="M8.5 21h7" {...stroke} />
        </svg>
      )
    case 'sleep':
      return (
        <svg {...props}>
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" {...stroke} />
        </svg>
      )
    case 'visualizer':
      return (
        <svg {...props}>
          <path d="M4 14v-4M8 18V6M12 16V8M16 19V5M20 14v-4" {...stroke} strokeWidth="2" />
        </svg>
      )
    case 'trash':
      return (
        <svg {...props}>
          <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7" {...stroke} />
          <path d="M10 10.5v5.5M14 10.5v5.5" {...stroke} />
        </svg>
      )
    case 'close':
      return (
        <svg {...props}>
          <path d="M6 6l12 12M18 6 6 18" {...stroke} strokeWidth="2" />
        </svg>
      )
    case 'check':
      return (
        <svg {...props}>
          <path d="m5 12.5 4.5 4.5L19 7" {...stroke} strokeWidth="2.2" />
        </svg>
      )
    case 'sparkles':
      return (
        <svg {...props}>
          <path d="M12 3.5 13.9 9l5.6 2-5.6 2-1.9 5.5-1.9-5.5L4.5 11l5.6-2L12 3.5Z" {...stroke} />
          <path d="M19 3.5v3M17.5 5h3" {...stroke} />
        </svg>
      )
    case 'smart':
      return (
        <svg {...props}>
          <path d="M5 6.5h14M5 11h9M5 15.5h6" {...stroke} />
          <path d="m15.5 14.5 1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6 1.6-3.4Z" fill="currentColor" transform="translate(-1.5 -4.5) scale(0.95)" />
        </svg>
      )
    case 'star':
      return (
        <svg {...props}>
          <path d="m12 4 2.4 5.1 5.6.7-4.1 3.9 1.1 5.6L12 16.6 7 19.3l1.1-5.6L4 9.8l5.6-.7L12 4Z" {...stroke} />
        </svg>
      )
    case 'search':
      return (
        <svg {...props}>
          <circle cx="10.5" cy="10.5" r="6.5" {...stroke} />
          <path d="m15.5 15.5 4.5 4.5" {...stroke} />
        </svg>
      )
    case 'backup':
      return (
        <svg {...props}>
          <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 5v4h-4M20 12a8 8 0 0 1-14 5.3L4 15M4 19v-4h4" {...stroke} />
        </svg>
      )
    case 'legal':
      return (
        <svg {...props}>
          <path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20V3.5Z" {...stroke} />
          <path d="M14 3.5V8h4.5M9 12h6M9 15.5h6" {...stroke} />
        </svg>
      )
    case 'edit':
      return (
        <svg {...props}>
          <path d="m4 20 1-4.5L16.5 4a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L8.5 19 4 20Z" {...stroke} />
          <path d="m14.5 6 3.5 3.5" {...stroke} />
        </svg>
      )
    case 'loop':
      return (
        <svg {...props}>
          <path d="M17 3.2 20.3 6.5 17 9.8" {...stroke} />
          <path d="M4.5 11.5V10a3.5 3.5 0 0 1 3.5-3.5h12" {...stroke} />
          <path d="M7 20.8 3.7 17.5 7 14.2" {...stroke} />
          <path d="M19.5 12.5V14a3.5 3.5 0 0 1-3.5 3.5H4" {...stroke} />
        </svg>
      )
    case 'up':
      return (
        <svg {...props}>
          <path d="m6 14 6-6 6 6" {...stroke} strokeWidth="2" />
        </svg>
      )
    case 'down':
      return (
        <svg {...props}>
          <path d="m6 10 6 6 6-6" {...stroke} strokeWidth="2" />
        </svg>
      )
    case 'sliders':
      return (
        <svg {...props}>
          <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" {...stroke} />
          <circle cx="15" cy="7" r="2" {...stroke} />
          <circle cx="9" cy="12" r="2" {...stroke} />
          <circle cx="17" cy="17" r="2" {...stroke} />
        </svg>
      )
    case 'podcast':
      return (
        <svg {...props}>
          <rect x="9" y="3.5" width="6" height="10" rx="3" {...stroke} />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0" {...stroke} />
          <path d="M12 17.5V21M8.5 21h7" {...stroke} />
        </svg>
      )
    case 'pin':
      return (
        <svg {...props}>
          <path d="M9.2 4h5.6l-.8 5 3 3v1.8H7v-1.8l3-3-.8-5Z" {...stroke} />
          <path d="M12 13.8V21" {...stroke} />
        </svg>
      )
    case 'cast':
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="13" rx="2" {...stroke} />
          <path d="M8.5 20h7" {...stroke} />
          <path d="M6.5 15.5a4.5 4.5 0 0 1 4.5-4.5" {...stroke} />
          <path d="M6.5 12.2a7.8 7.8 0 0 1 7.8-7.7" {...stroke} />
          <circle cx="6.6" cy="15.4" r="1" fill="currentColor" />
        </svg>
      )
    case 'mini':
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2" {...stroke} />
          <rect x="11.5" y="11.5" width="7" height="5" rx="1" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      )
    case 'more':
      return (
        <svg {...props}>
          <circle cx="5" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" />
          <circle cx="19" cy="12" r="1.7" fill="currentColor" />
        </svg>
      )
    case 'tv':
      return (
        <svg {...props}>
          <rect x="3" y="4.5" width="18" height="12.5" rx="2" {...stroke} />
          <path d="M8.5 20h7M12 17v3" {...stroke} />
        </svg>
      )
    case 'speaker':
      return (
        <svg {...props}>
          <rect x="6" y="3" width="12" height="18" rx="2" {...stroke} />
          <circle cx="12" cy="14" r="3.2" {...stroke} />
          <circle cx="12" cy="7.5" r="1.1" fill="currentColor" />
        </svg>
      )
    case 'headphones':
      return (
        <svg {...props}>
          <path d="M4 14.5v-2.5a8 8 0 0 1 16 0v2.5" {...stroke} />
          <rect x="3" y="13.5" width="4.5" height="7" rx="2" {...stroke} />
          <rect x="16.5" y="13.5" width="4.5" height="7" rx="2" {...stroke} />
        </svg>
      )
    case 'bluetooth':
      return (
        <svg {...props}>
          <path d="m7 7 10 10-5 4V3l5 4L7 17" {...stroke} />
        </svg>
      )
    case 'phone':
      return (
        <svg {...props}>
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" {...stroke} />
          <path d="M10.5 18.5h3" {...stroke} />
        </svg>
      )
    case 'computer':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="12" rx="2" {...stroke} />
          <path d="M8 20h8M12 16v4" {...stroke} />
        </svg>
      )
  }
}
