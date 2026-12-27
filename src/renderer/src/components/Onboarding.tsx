import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

interface OnboardingProps {
  onFinish: (accepted: boolean) => void
}

interface Step {
  icon: string
  eyebrow: string
  title: string
  body: string
  points: string[]
}

const STEPS: Step[] = [
  {
    icon: 'sparkles',
    eyebrow: 'Welcome',
    title: 'Meet tosho',
    body: 'tosho plays your Navidrome library on your phone. This short tour shows what is new and where to find each setting.',
    points: [
      'The sidebar opens Home, Favorites, Albums, Tracks, Artists, Genres, Folders, Radio and Playlists.',
      'Home recommends music from what you play and what you skip.',
      'You can replay this tour from Settings at any time.'
    ]
  },
  {
    icon: 'home',
    eyebrow: 'Home and library',
    title: 'Your library, sorted your way',
    body: 'Home collects your recent listening, recommended tracks, albums and genre shortcuts in one place.',
    points: [
      'Favorites shows the songs, albums and artists you starred.',
      'Genres, Folders and Radio Stations follow the data on your Navidrome server.',
      'Album pages can be installed to your device with the Install button.'
    ]
  },
  {
    icon: 'shuffle',
    eyebrow: 'Shuffle mixes',
    title: 'Two playlist mix options',
    body: 'Playlists and albums have a Random mix button. It drops you at a random track and shuffles the rest of the list.',
    points: [
      'The Shuffle button in the player bar reshuffles what you are listening to now. The current track keeps playing.',
      'Both buttons can be hidden in Settings › Playback.',
      'Random mix and shuffle switch are on by default.'
    ]
  },
  {
    icon: 'smart',
    eyebrow: 'Playlists',
    title: 'Smart playlists and imports',
    body: 'Smart playlists build themselves from rules, such as genre contains jazz, year at least 1990, or taste score above 1.',
    points: [
      'Use + in the Playlists section to build a smart playlist with rules.',
      'Use Import to copy playlists from Navidrome, Feishin and Spotify, or paste a text track list.',
      'Spotify links need a free Spotify Client ID and Secret in Settings › Imports.'
    ]
  },
  {
    icon: 'sleep',
    eyebrow: 'Player',
    title: 'Sleep timer, Auto DJ and queue',
    body: 'The player bar holds the queue, lyrics and sleep timer. Open the queue to reorder or remove tracks.',
    points: [
      'Sleep timer: 15, 30, 45 or 60 minutes, or stop at the end of the current track.',
      'Auto DJ picks the next song from your library and favours tracks you finish over tracks you skip.',
      'Taste scores are kept on this device only. The sleep timer and Auto DJ can be turned off in Settings.'
    ]
  },
  {
    icon: 'visualizer',
    eyebrow: 'Sound',
    title: 'Visualizer and sound options',
    body: 'The visualizer draws live bars or a wave from the audio. Settings › Audio has presets for bass, vocal, rock and electronic.',
    points: [
      '360° spatial audio moves the sound around your head. Use headphones for the best result.',
      'Mono audio mixes both channels into one for single-speaker setups.',
      'The visualizer style and sound options are in Settings.'
    ]
  },
  {
    icon: 'lyrics',
    eyebrow: 'Lyrics and privacy',
    title: 'Lyrics, data and legal',
    body: 'The Lyrics button asks several public lyric sites for the current track. You choose which sites are used in Settings › Lyrics.',
    points: [
      'Your Navidrome password stays on this device and is encrypted when the system supports it.',
      'Play history and taste scores never leave this device, unless you enable server scrobbling.',
      'The Privacy Policy, EULA, open-source licence, data consent and third-party licences are under Settings › Legal.'
    ]
  }
]

const PHONE_STEPS: Step[] = [
  {
    icon: 'sparkles',
    eyebrow: 'Welcome',
    title: 'Meet tosho',
    body: 'tosho plays your Navidrome library on your phone. This short tour shows what is new and where to find each setting.',
    points: [
      'The bottom tab bar opens Home, Search, Albums and Artists. More holds the other pages, playlists and Settings.',
      'Home recommends music from what you play and what you skip.',
      'You can replay this tour from Settings at any time.'
    ]
  },
  {
    icon: 'home',
    eyebrow: 'Home and library',
    title: 'Your library, sorted your way',
    body: 'Home collects your recent listening, recommended tracks, albums and genre shortcuts in one place.',
    points: [
      'Favorites shows the songs, albums and artists you starred.',
      'Genres, Folders and Radio Stations follow the data on your Navidrome server.',
      'Tap the song title, artist name or artwork in the play bar to open the Now Playing card.'
    ]
  },
  {
    icon: 'shuffle',
    eyebrow: 'Shuffle mixes',
    title: 'Two playlist mix options',
    body: 'Playlists and albums have a Random mix button. It drops you at a random track and shuffles the rest of the list.',
    points: [
      'The Shuffle button in the play bar reshuffles what you are listening to now. The current track keeps playing.',
      'Random mix can be hidden in Settings › Playback.',
      'Random mix is on by default.'
    ]
  },
  {
    icon: 'smart',
    eyebrow: 'Playlists',
    title: 'Smart playlists',
    body: 'Smart playlists build themselves from rules, such as genre contains jazz, year at least 1990, or taste score above 1.',
    points: [
      'Open More to find your playlists and to make a new playlist.',
      'Use New smart playlist in More to build a playlist with rules.',
      'Smart playlists sit next to your other playlists.'
    ]
  },
  {
    icon: 'sleep',
    eyebrow: 'Player',
    title: 'Sleep timer, Auto DJ and queue',
    body: 'The play bar has shuffle, loop, play and the sleep timer. Open the Now Playing card from the play bar to see the queue, lyrics and the artist card.',
    points: [
      'Sleep timer: 15, 30, 45 or 60 minutes, or stop at the end of the current track.',
      'Auto DJ picks the next song from your library and favours tracks you finish over tracks you skip.',
      'Taste scores are kept on this device only. The sleep timer and Auto DJ can be turned off in Settings.'
    ]
  },
  {
    icon: 'lyrics',
    eyebrow: 'Lyrics and privacy',
    title: 'Lyrics, data and legal',
    body: 'The Now Playing card shows lyrics for the current track. You choose which sites are used in Settings › Lyrics.',
    points: [
      'Your Navidrome password stays on this device and is encrypted when the system supports it.',
      'Play history and taste scores never leave this device, unless you enable server scrobbling.',
      'The Privacy Policy, EULA, open-source licence, data consent and third-party licences are under Settings › Legal.'
    ]
  }
]

export function Onboarding({ onFinish }: OnboardingProps) {
  const isPhone = document.documentElement.classList.contains('is-ios')
  const steps = isPhone ? PHONE_STEPS : STEPS
  const [step, setStep] = useState(0)
  const [accepted, setAccepted] = useState(false)
  const current = steps[step]
  const isLast = step === steps.length - 1
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = dialogRef.current
    const first = node?.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled)')
    first?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onFinish(false)
        return
      }
      if (event.key !== 'Tab') return
      const node = dialogRef.current
      if (!node) return
      const items = Array.from(
        node.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), [href], select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((item) => item.offsetParent !== null)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onFinish])

  return (
    <div className="modal-backdrop onboarding-backdrop">
      <div className="modal onboarding-modal" role="dialog" aria-modal="true" aria-label="Welcome to tosho" ref={dialogRef}>
        <div className="onboarding-top">
          <span className="onboarding-step">
            Step {step + 1} of {steps.length}
          </span>
          <button type="button" className="link-btn" onClick={() => onFinish(false)}>
            Skip tour
          </button>
        </div>

        <div className="onboarding-icon">
          <Icon name={current.icon as never} size={30} />
        </div>
        <h2>{current.title}</h2>
        <p className="onboarding-body">{current.body}</p>
        <ul className="onboarding-points">
          {current.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>

        {isLast && (
          <>
            <div className="flash-warning onboarding-flash" role="note">
              <Icon name="alert" size={18} />
              <div>
                <strong>Photosensitivity and flash warning</strong>
                <p>
                  {isPhone
                    ? 'Bright colors and flashing images can affect photosensitivity. Stop and take a break if you feel dizzy or sick. You can turn on Reduce motion in Settings › Accessibility.'
                    : 'The full screen visualizer shows moving patterns and flashing lights. Stop it and take a break if you feel dizzy or sick. You can turn on Reduce motion in Settings › Accessibility.'}
                </p>
              </div>
            </div>
            <label className="consent-check">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span>
                I have read and agree to the EULA and the Privacy Policy, including the photosensitivity
                and flash warning, and I consent to the local data use described there. These documents
                are also in Settings › Legal.
              </span>
            </label>
          </>
        )}

        <div className="onboarding-footer">
          <div className="onboarding-dots" aria-hidden="true">
            {steps.map((item, position) => (
              <span key={item.title} className={position === step ? 'is-active' : undefined} />
            ))}
          </div>
          <div className="onboarding-buttons">
            {step > 0 && (
              <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)}>
                Back
              </button>
            )}
            {!isLast ? (
              <button type="button" className="btn-primary" onClick={() => setStep(step + 1)}>
                Next
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                disabled={!accepted}
                onClick={() => onFinish(true)}
              >
                Start listening
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
