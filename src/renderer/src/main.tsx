import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { MiniPlayer } from './MiniPlayer'
import './styles.css'
import './design.css'

const container = document.getElementById('root')
if (!container) throw new Error('Root element was not found.')

const isMini = new URLSearchParams(window.location.search).get('mini') === '1'

async function boot(): Promise<void> {
  if (!window.tosho) {
    const { installIosBridge } = await import('./ios/bridge')
    installIosBridge()
  }
  createRoot(container as HTMLElement).render(
    <StrictMode>{isMini ? <MiniPlayer /> : <App />}</StrictMode>
  )
}

void boot()
