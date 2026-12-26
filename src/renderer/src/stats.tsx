import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { CatPersonalitySetting, PlayStats } from '../../shared/types'

const StatsContext = createContext<PlayStats>({})
const CatPersonalityContext = createContext<CatPersonalitySetting>('witch')

interface StatsProviderProps {
  version: number
  catPersonality?: CatPersonalitySetting
  children: ReactNode
}

export function StatsProvider({ version, catPersonality = 'witch', children }: StatsProviderProps) {
  const [stats, setStats] = useState<PlayStats>({})

  useEffect(() => {
    let alive = true
    window.tosho
      .getStats()
      .then((next) => {
        if (alive) setStats(next)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [version])

  return (
    <StatsContext.Provider value={stats}>
      <CatPersonalityContext.Provider value={catPersonality}>{children}</CatPersonalityContext.Provider>
    </StatsContext.Provider>
  )
}

export function useStats(): PlayStats {
  return useContext(StatsContext)
}

export function useCatPersonality(): CatPersonalitySetting {
  return useContext(CatPersonalityContext)
}
