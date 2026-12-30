import type { Task } from './types.ts'

type Due = Pick<Task, 'due_date' | 'due_time' | 'due_tz'>

const formats = new Map<string, Intl.DateTimeFormat>()
function wallClock(tz: string) {
  let format = formats.get(tz)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formats.set(tz, format)
  }
  return format
}

function wallParts(instant: Date, tz: string) {
  const parts: Record<string, string> = {}
  for (const { type, value } of wallClock(tz).formatToParts(instant)) parts[type] = value
  return parts
}

/** Plain-date arithmetic uses UTC only as a calendar, so no time zone can shift it. */
function toUtc(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

const DAY = 86_400_000

export function deviceTz(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function todayIn(now: Date, tz: string): string {
  const p = wallParts(now, tz)
  return `${p.year}-${p.month}-${p.day}`
}

export function addDays(date: string, n: number): string {
  return new Date(toUtc(date) + n * DAY).toISOString().slice(0, 10)
}

export function endOfWeek(date: string, weekStart: 0 | 1): string {
  const intoWeek = (new Date(toUtc(date)).getUTCDay() - weekStart + 7) % 7
  return addDays(date, 6 - intoWeek)
}

/** The exact moment a wall-clock date and time happens in a zone. */
export function instantIn(date: string, time: string, tz: string): Date {
  const [h, min] = time.split(':').map(Number)
  const wanted = toUtc(date) + (h * 60 + min) * 60_000
  const offsetAt = (ms: number) => {
    const p = wallParts(new Date(ms), tz)
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms
  }
  // The second pass settles times close to a clock change.
  const guess = wanted - offsetAt(wanted)
  return new Date(wanted - offsetAt(guess))
}

export function dueInstant(due: Due): Date | null {
  if (!due.due_date || !due.due_time) return null
  return instantIn(due.due_date, due.due_time, due.due_tz ?? deviceTz())
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function formatDay(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, 1)) return 'Tomorrow'
  if (date === addDays(today, -1)) return 'Yesterday'
  // Around New Year a weekday helps more than the year does.
  const near = Math.abs(toUtc(date) - toUtc(today)) <= 90 * DAY
  const sameYear = near || date.slice(0, 4) === today.slice(0, 4)
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? { weekday: 'short' } : { year: 'numeric' }),
  }).format(toUtc(date))
}

export function formatDue(due: Due, today: string): string {
  if (!due.due_date) return ''
  const day = formatDay(due.due_date, today)
  return due.due_time ? `${day}, ${formatTime(due.due_time)}` : day
}
