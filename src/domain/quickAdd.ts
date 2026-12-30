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

const PART = /\b(ch|chs|chapters?|pp?|pgs?|pages?|sections?|units?|problems?|parts?|lessons?|questions?|exercises?|nos?)\.?\s*#?$|#$/i

function isMisread(text: string, result: chrono.ParsedResult): boolean {
  const { start } = result
  const hasHour = start.isCertain('hour')
  const hasDay = start.isCertain('day') || start.isCertain('weekday')
  if (!hasHour && !hasDay) return true // a bare month, such as "March"
  const before = text.slice(0, result.index)
  const after = text.slice(result.index + result.text.length)
  // "1 hour of reading" is how long, not when. "In 1 hour" is when.
  if (/^(for\s+)?(\d|an?\b|half\b|one\b|two\b|three\b).*(second|minute|min|hour|hr|day|week|month|year)s?$/i.test(result.text)) return true
  // "Read ch 2/3" and "3/4 of the essay" are parts, not dates.
  if (/^\d+\/\d+$/.test(result.text) && (PART.test(before) || /^\s+of\b/i.test(after))) return true
  if (hasHour || !/^(sat|sun)$/i.test(result.text)) return false
  return after.trim() !== '' && !/\b(on|by|due|this|next)\s+$/i.test(before)
}

/** The title once the date is taken out, with nothing left dangling where it was. */
function without(before: string, after: string): string {
  let start = before
  let end = after
  if (/\(\s*((due|by|on)\s+)*$/i.test(start) && /^\s*\)/.test(end)) {
    start = start.replace(/\([^(]*$/, '')
    end = end.replace(/^\s*\)/, '')
  }
  start = start.replace(/(^|\s)(due|by|on|for)(\s+(by|on))?\s*$/i, ' ').replace(/(\s+[-–—|]+|[:,])+\s*$/, '').trim()
  if (!start) end = end.replace(/^[\s:,|–—-]+/, '')
  return (/^[,.;:!?)]/.test(end) ? start + end : `${start} ${end}`).replace(/\s+/g, ' ').trim()
}

export function parseQuickAdd(input: string, now: Date): QuickAdd {
  const text = input.trim()
  const untouched: QuickAdd = { title: text, due_date: null, due_time: null, matched: null }
  const result = chrono.parse(text, now, { forwardDate: true }).findLast((r) => !isMisread(text, r))
  if (!result) return untouched

  const { start } = result
  const hasDay = start.isCertain('day') || start.isCertain('weekday')
  let date = new Date(start.get('year')!, start.get('month')! - 1, start.get('day')!)
  let time: string | null = null
  if (/\bmidnight\b/i.test(result.text)) {
    // "Friday midnight" means as Friday ends.
    time = '23:59'
    if (!hasDay) date = now
  } else if (start.isCertain('hour')) {
    let hour = start.get('hour')!
    const minute = start.get('minute') ?? 0
    if (!start.isCertain('meridiem') && hour >= 1 && hour <= 7) hour += 12
    time = `${pad(hour)}:${pad(minute)}`
    if (!hasDay) {
      date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
      if (date <= now) date.setDate(date.getDate() + 1)
    }
  }

  const title = without(text.slice(0, result.index), text.slice(result.index + result.text.length))
  if (!title) return untouched
  return { title, due_date: plainDate(date), due_time: time, matched: result.text }
}

export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^([-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
}

const LONGEST_TITLE = 500

/** Moves what a title can't hold to the top of the notes, so nothing pasted is lost. */
export function fitTitle(title: string, notes = ''): { title: string; notes: string } {
  if (title.length <= LONGEST_TITLE) return { title, notes }
  let end = LONGEST_TITLE
  // Don't cut an emoji in half.
  if (/[\ud800-\udbff]/.test(title[end - 1])) end -= 1
  return { title: title.slice(0, end), notes: [title.slice(end), notes].filter(Boolean).join('\n') }
}
