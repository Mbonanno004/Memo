import type { Backend, DeviceAddress } from '../data/backend.ts'

/** needs_install: an iPhone or iPad, where only a Home Screen app can get reminders. */
export type PushState = 'needs_install' | 'ask' | 'on' | 'blocked' | 'unsupported'

const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // An iPad calls itself a Mac, but no Mac has a touch screen.
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

const isInstalled = () => (navigator as { standalone?: boolean }).standalone === true

export function pushState(): PushState {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY
  if (isApple() && !isInstalled()) return 'needs_install'
  if (!key || typeof Notification === 'undefined' || typeof PushManager === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported'
  }
  return Notification.permission === 'granted' ? 'on' : Notification.permission === 'denied' ? 'blocked' : 'ask'
}

const serverKey = () =>
  Uint8Array.from(atob(import.meta.env.VITE_VAPID_PUBLIC_KEY.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

const within = <T>(ms: number, work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, fail) => setTimeout(() => fail(new Error('took too long')), ms))])

const registration = () => within(10_000, navigator.serviceWorker.ready)

async function subscribe(): Promise<PushSubscription> {
  const { pushManager } = await registration()
  const key = serverKey()
  const existing = await pushManager.getSubscription()
  if (existing) {
    const used = existing.options.applicationServerKey
    if (used && String(new Uint8Array(used)) === String(key)) return existing
    await existing.unsubscribe()
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
}

async function register(backend: Backend) {
  const { endpoint, keys } = (await subscribe()).toJSON()
  await backend.registerDevice({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth } as DeviceAddress)
}

/** Call only from a tap: browsers refuse to ask otherwise. Throws when it can't be finished. */
export async function enablePush(backend: Backend): Promise<void> {
  if ((await Notification.requestPermission()) === 'granted') await register(backend)
}

/** Run each time Memo opens, because browsers replace subscriptions now and then. */
export async function refreshPush(backend: Backend): Promise<void> {
  if (pushState() === 'on') await register(backend)
}

/** Stops reminders on this device. If the server can't be told, it finds the address dead when it next sends. */
export async function forgetPush(backend: Backend): Promise<void> {
  if (pushState() !== 'on') return
  const subscription = await (await registration()).pushManager.getSubscription()
  if (!subscription) return
  await Promise.allSettled([within(5000, backend.removeDevice(subscription.endpoint)), subscription.unsubscribe()])
}
