
import type { ToshoApi } from '../../shared/types'

declare global {
  interface Window {
    tosho: ToshoApi
  }
}

export {}
