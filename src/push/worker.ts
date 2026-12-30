interface Payload {
  id: string
  title: string
  body: string
  url: string
}

type Shows = { showNotification(title: string, options: NotificationOptions): Promise<void> }

/** Always shows something. iPhones cancel the subscription of an app that stays silent. */
export function showPush(registration: Shows, data: { json(): unknown } | null): Promise<void> {
  let payload: Partial<Payload> = {}
  try {
    payload = (data?.json() ?? {}) as Partial<Payload>
  } catch {
    // Shown with the words below.
  }
  return registration.showNotification(payload.title ?? 'Memo', {
    body: payload.body ?? 'You have a reminder.',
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
