import * as chrono from 'chrono-node'

export interface QuickAdd {
  title: string
  due_date: string | null
  due_time: string | null
  /** The words read as a date, so the person can see and refuse them. */
  matched: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')
const plainDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function isMisread(text: string, result: chrono.ParsedResult): boolean {
  const { start } = result
  const hasHour = start.isCertain('hour')
  const hasDay = start.isCertain('day') || start.isCertain('weekday')
  if (!hasHour && !hasDay) return true // a bare month, such as "March"
  if (hasHour || !/^(sat|sun)$/i.test(result.text)) return false
  const before = text.slice(0, result.index)
  const endsText = text.slice(result.index + result.text.length).trim() === ''
  return !endsText && !/\b(on|by|due|this|next)\s+$/i.test(before)
}

export function parseQuickAdd(input: string, now: Date): QuickAdd {
  const text = input.trim()
  const untouched: QuickAdd = { title: text, due_date: null, due_time: null, matched: null }
  const result = chrono.parse(text, now, { forwardDate: true }).at(-1)
  if (!result || isMisread(text, result)) return untouched

  const { start } = result
  const hasDay = start.isCertain('day') || start.isCertain('weekday')
  let date = new Date(start.get('year')!, start.get('month')! - 1, start.get('day')!)
  let time: string | null = null
  if (start.isCertain('hour')) {
    let hour = start.get('hour')!
    const minute = start.get('minute') ?? 0
    if (!start.isCertain('meridiem') && hour >= 1 && hour <= 7) hour += 12
    time = `${pad(hour)}:${pad(minute)}`
    if (!hasDay) {
      date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
      if (date <= now) date.setDate(date.getDate() + 1)
    }
  }

  const before = text.slice(0, result.index).replace(/(^|\s)(due|by|on)(\s+(by|on))?\s*$/i, ' ')
  const after = text.slice(result.index + result.text.length)
  const title = `${before} ${after}`.replace(/\s+/g, ' ').trim()
  if (!title) return untouched
  return { title, due_date: plainDate(date), due_time: time, matched: result.text }
}

export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^([-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
}
