import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 768px)'
const list = () => window.matchMedia?.(QUERY)

/** True where there's room for the sidebar and columns. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = list()
      media?.addEventListener('change', listener)
      return () => media?.removeEventListener('change', listener)
    },
    () => list()?.matches ?? false,
  )
}
