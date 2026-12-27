import { useState } from 'react'
import type { FocusEvent, FormEvent } from 'react'
import type { Session } from '../../../shared/types'
import logoUrl from '../assets/logo.png'
import { Icon } from '../components/Icon'
import { ToshoMascot } from '../components/ToshoMascot'
import { WitchCauldron } from '../components/WitchCauldron'

interface LoginScreenProps {
  onLoggedIn: (session: Session) => void
}

const focusFirstField = typeof navigator === 'undefined' || !/iPhone|iPad|iPod/.test(navigator.userAgent)
export function LoginScreen({ onLoggedIn }: LoginScreenProps) {
  const isPhoneApp = document.documentElement.classList.contains('is-ios')
  const [serverUrl, setServerUrl] = useState('http://localhost:4533')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function keepFieldVisible(event: FocusEvent<HTMLInputElement>): void {
    if (!isPhoneApp) return
    const field = event.currentTarget
    window.setTimeout(() => {
      field.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 320)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return

    setBusy(true)
    setError(null)
    try {
      const session = await window.tosho.login({ serverUrl, username, password })
      onLoggedIn(session)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sign in. Try again.')
      setBusy(false)
    }
  }

  return (
    <main className="login-screen">
      <div className="login-orbit login-orbit-one" aria-hidden="true" />
      <div className="login-orbit login-orbit-two" aria-hidden="true" />

      <div className="login-layout">
        <section className="login-intro" aria-label="About tosho">
          <div className="login-brand">
            <img className="login-logo" src={logoUrl} alt="tosho logo" draggable={false} />
            <h1>tosho</h1>
            <p className="login-tagline">Your Navidrome library, on your phone.</p>
          </div>
          <div className="login-art">
            <WitchCauldron className="login-cauldron" />
            {isPhoneApp && <ToshoMascot size={110} mood="idle" className="login-mascot" />}
          </div>
          <p className="login-cauldron-caption">Stir up your library.</p>
        </section>

        <form className="login-card" onSubmit={handleSubmit} noValidate>
          <h2 className="login-card-title">Sign in to Navidrome</h2>

          {error && (
            <div className="form-error" id="login-error" role="alert">
              <Icon name="alert" size={17} />
              <span>{error}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="server">Server address</label>
            <input
              id="server"
              name="server"
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="http://localhost:4533"
              value={serverUrl}
              onFocus={keepFieldVisible}
              onChange={(event) => {
                setServerUrl(event.target.value)
                if (error) setError(null)
              }}
              disabled={busy}
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Your Navidrome username"
              value={username}
              onFocus={keepFieldVisible}
              onChange={(event) => {
                setUsername(event.target.value)
                if (error) setError(null)
              }}
              disabled={busy}
              autoCapitalize="none"
              spellCheck={false}
              autoFocus={focusFirstField}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Your Navidrome password"
              value={password}
              onFocus={keepFieldVisible}
              onChange={(event) => {
                setPassword(event.target.value)
                if (error) setError(null)
              }}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              required
            />
          </div>

          <button className="btn-primary login-submit" type="submit" disabled={busy}>
            {busy ? (
              <>
                <Icon name="spinner" size={18} className="icon-spin" />
                <span>Connecting…</span>
              </>
            ) : (
              'Connect to Navidrome'
            )}
          </button>

          <p className="login-footnote">
            Use the address and account of your Navidrome server. Your password goes only to that
            server.
          </p>
        </form>
      </div>
    </main>
  )
}
