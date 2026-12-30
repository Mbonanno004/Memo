import { useCallback, useEffect, useRef, useState } from 'react'

const SAVE_AFTER = 500

/**
 * Text being typed. Saves after a short pause, and at once when `flush` is called, the
 * field goes away, or Memo leaves the screen. Until something is typed it shows `value`,
 * so changes from another device appear.
 */
export function useDraft(value: string, save: (text: string) => Promise<unknown>) {
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(save)
  latest.current = save

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const text = pending.current
    pending.current = null
    if (text !== null) await latest.current(text)
    // Something newer may have been typed while that was saving.
    if (pending.current === null) setDraft(null)
  }, [])

  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && void flush()
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      void flush()
    }
  }, [flush])

  return {
    text: draft ?? value,
    change(text: string) {
      setDraft(text)
      pending.current = text
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), SAVE_AFTER)
    },
    flush,
  }
}
