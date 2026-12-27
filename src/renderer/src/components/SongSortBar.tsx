import { SONG_SORT_OPTIONS, defaultDirFor } from '../sort'
import type { SongSortKey, SongSortState } from '../sort'

interface SongSortBarProps {
  sort: SongSortState
  onChange: (next: SongSortState) => void
}

export function SongSortBar({ sort, onChange }: SongSortBarProps) {
  function choose(key: SongSortKey): void {
    if (key === sort.key) {
      if (key === 'default') return
      onChange({ key, dir: sort.dir === 'asc' ? 'desc' : 'asc' })
      return
    }
    onChange({ key, dir: defaultDirFor(key) })
  }

  return (
    <div className="sort-bar" role="group" aria-label="Sort songs">
      <span className="sort-bar-label">Sort by</span>
      {SONG_SORT_OPTIONS.map((option) => {
        const active = sort.key === option.key
        const arrow = active && option.key !== 'default' ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''
        return (
          <button
            key={option.key}
            type="button"
            className={`sort-btn${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => choose(option.key)}
            title={
              option.key === 'default'
                ? 'Keep the original order'
                : `Sort by ${option.label}. Click again to reverse the order.`
            }
          >
            {option.label}
            {arrow}
          </button>
        )
      })}
    </div>
  )
}
