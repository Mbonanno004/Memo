import { deviceTz, formatDay, formatTime, todayIn } from '../domain/dates.ts'

interface Payload {
  id: string
  title: string
  body: string
  due_date: string | null
  due_time: string | null
  url: string
}

type Shows = { showNotification(title: string, options: NotificationOptions): Promise<void> }

/** Worked out when it's shown, because a phone that was off gets its reminders late. */
function dueWords({ due_date, due_time }: Partial<Payload>, now: Date): string {
  if (!due_date) return ''
  const day = formatDay(due_date, todayIn(now, deviceTz()))
  const time = due_time ? ` at ${formatTime(due_time)}` : ''
  if (day === 'Today' && time) return `due${time}`
  return `due ${/^(Today|Tomorrow|Yesterday)$/.test(day) ? day.toLowerCase() : day}${time}`
}

/** Always shows something. iPhones cancel the subscription of an app that stays silent. */
export function showPush(registration: Shows, data: { json(): unknown } | null, now = new Date()): Promise<void> {
  let payload: Partial<Payload> = {}
  try {
    payload = (data?.json() ?? {}) as Partial<Payload>
  } catch {
    // Shown with the words below.
  }
  return registration.showNotification(payload.title ?? 'Memo', {
    body: payload.body ? [payload.body, dueWords(payload, now)].filter(Boolean).join(', ') : 'You have a reminder.',
    tag: payload.id,
    icon: '/icons/icon-192.png',
    data: { url: payload.url ?? '/' },
  })
}

interface Windows {
  matchAll(): Promise<readonly { focus(): Promise<unknown>; postMessage(message: unknown): void }[]>
  openWindow(url: string): Promise<unknown>
}

export async function openTask(windows: Windows, { url }: { url: string }): Promise<void> {
  const [open] = await windows.matchAll()
  if (!open) {
    await windows.openWindow(url)
    return
  }
  open.postMessage({ open: url })
  await open.focus()
}
