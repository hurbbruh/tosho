import { useState } from 'react'
import type { ReactElement } from 'react'
import privacyDoc from '../legal/PRIVACY.md?raw'
import eulaDoc from '../legal/EULA.md?raw'
import ipDoc from '../legal/INTELLECTUAL_PROPERTY.md?raw'
import securityDoc from '../legal/DATA_SECURITY.md?raw'
import licensesDoc from '../legal/THIRD_PARTY_LICENSES.md?raw'
import flashDoc from '../legal/FLASH_WARNING.txt?raw'
import { Icon } from '../components/Icon'

interface LegalViewProps {
  onBack: () => void
}

type LegalTab = 'privacy' | 'eula' | 'flash' | 'ip' | 'security' | 'licenses'

const TABS: Array<{ id: LegalTab; label: string; doc: string }> = [
  { id: 'privacy', label: 'Privacy Policy', doc: privacyDoc },
  { id: 'eula', label: 'EULA', doc: eulaDoc },
  { id: 'flash', label: 'Flash warning', doc: flashDoc },
  { id: 'ip', label: 'Intellectual Property', doc: ipDoc },
  { id: 'security', label: 'Data and Security', doc: securityDoc },
  { id: 'licenses', label: 'Third-party licenses', doc: licensesDoc }
]

function renderMarkdown(source: string): ReactElement[] {
  const lines = source.replace(/\r/g, '').split('\n')
  const blocks: ReactElement[] = []
  let list: string[] = []
  let paragraph: string[] = []
  let key = 0

  const flushList = (): void => {
    if (list.length === 0) return
    const items = list
    list = []
    blocks.push(
      <ul key={`ul-${key++}`}>
        {items.map((item, position) => (
          <li key={position}>{item}</li>
        ))}
      </ul>
    )
  }

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return
    const text = paragraph.join(' ')
    paragraph = []
    blocks.push(<p key={`p-${key++}`}>{text}</p>)
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      flushList()
      flushParagraph()
      continue
    }
    if (line.startsWith('### ')) {
      flushList()
      flushParagraph()
      blocks.push(<h3 key={`h3-${key++}`}>{line.slice(4)}</h3>)
    } else if (line.startsWith('## ')) {
      flushList()
      flushParagraph()
      blocks.push(<h2 key={`h2-${key++}`}>{line.slice(3)}</h2>)
    } else if (line.startsWith('# ')) {
      flushList()
      flushParagraph()
      blocks.push(<h1 key={`h1-${key++}`}>{line.slice(2)}</h1>)
    } else if (line.startsWith('- ')) {
      flushParagraph()
      list.push(line.slice(2))
    } else {
      flushList()
      paragraph.push(line)
    }
  }

  flushList()
  flushParagraph()
  return blocks
}

export function LegalView({ onBack }: LegalViewProps) {
  const [tab, setTab] = useState<LegalTab>('privacy')
  const current = TABS.find((item) => item.id === tab) ?? TABS[0]

  return (
    <section className="page detail-page legal-page" aria-labelledby="legal-title">
      <button type="button" className="back-btn" onClick={onBack}>
        <Icon name="back" size={17} />
        <span>Back</span>
      </button>

      <header className="page-head">
        <div>
          <p className="eyebrow">tosho</p>
          <h1 id="legal-title">Legal documents</h1>
          <p className="page-subtitle">
            tosho is open source under the MIT licence. These documents ship with the app and live in the
            src/renderer/src/legal folder of the source code.
          </p>
        </div>
      </header>

      <div className="flash-warning" role="note" aria-label="Photosensitivity and flash warning">
        <Icon name="alert" size={18} />
        <div>
          <strong>Photosensitivity and flash warning</strong>
          <p>
            The full screen visualizer shows moving patterns, bright colors and flashing lights. Stop it
            and take a break if you feel dizzy, confused or sick. Keep the room light on, take breaks,
            and turn on Reduce motion in Settings › Accessibility. This warning is also in the EULA and
            in the installer before you download.
          </p>
        </div>
      </div>

      <div className="tab-row legal-tabs" role="tablist" aria-label="Legal documents">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`tab-btn${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <article className="legal-doc" aria-label={current.label}>
        <div className="legal-body">{renderMarkdown(current.doc)}</div>
      </article>
    </section>
  )
}
