import { useEffect, useState } from 'react'
import { addDays, deviceTz, instantIn, todayIn } from './dates.ts'

/** The longest a timer may run, which also covers a clock that was changed. */
const MAX_WAIT = 3_600_000

/**
 * The current time, moving on at local midnight, at each moment in `alsoAt`, and whenever
 * Memo comes back into view, so groups such as Overdue stay right in an app left open.
 */
export function useNow(alsoAt: Date[] = []): Date {
  const [now, setNow] = useState(() => new Date())
  const tz = deviceTz()
  const midnight = instantIn(addDays(todayIn(now, tz), 1), '00:00', tz).getTime()
  const next = Math.min(midnight, ...alsoAt.map((d) => d.getTime()).filter((t) => t > now.getTime()))
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const seen = () => document.visibilityState === 'visible' && refresh()
    const timer = setTimeout(refresh, Math.min(MAX_WAIT, Math.max(0, next - Date.now()) + 50))
    document.addEventListener('visibilitychange', seen)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [next, now])
  return now
}
