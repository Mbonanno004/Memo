import { createContext, useContext, useEffect, useState } from 'react'
import type { Backend } from '../data/backend.ts'
import { enablePush, pushState } from './register.ts'

export const BackendContext = createContext<Backend | null>(null)

export function useBackend(): Backend {
  const backend = useContext(BackendContext)
  if (!backend) throw new Error('no backend')
  return backend
}

export function usePush() {
  const backend = useBackend()
  const [state, setState] = useState(pushState)
  // Coming back from the browser's settings, the answer may have changed.
  useEffect(() => {
    const look = () => setState(pushState())
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  return {
    state,
    async enable() {
      try {
        await enablePush(backend)
      } finally {
        setState(pushState())
      }
    },
    sendTest: () => backend.testReminder(),
  }
}
