import type { Place } from '../domain/types.ts'
import { isOpen } from '../shell/pins.ts'

const KEY = 'memo.archive-later'
const WAIT = 14 * 86_400_000

/** Semester ID to the time until which not to ask again. Kept on this device. */
export type Snoozed = Record<string, number>

export function readSnoozed(): Snoozed {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function snooze(id: string): Snoozed {
  const next = { ...readSnoozed(), [id]: Date.now() + WAIT }
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

/** A semester whose last day has passed and that the person hasn't put off. */
export function archiveCandidate(places: Place[], today: string, snoozed: Snoozed, now: number): Place | null {
  return (
    places.find(
      (p) => p.kind === 'semester' && isOpen(p) && p.end_date && p.end_date < today && (snoozed[p.id] ?? 0) <= now,
    ) ?? null
  )
}

export function newerSemester(places: Place[], than: Place): Place | null {
  const newer = places.filter(
    (p) => p.kind === 'semester' && isOpen(p) && p.id !== than.id && (p.start_date ?? '') > (than.start_date ?? ''),
  )
  return newer.sort((a, b) => (b.start_date! < a.start_date! ? -1 : 1))[0] ?? null
}
