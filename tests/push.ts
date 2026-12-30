import { vi } from 'vitest'
import type { Backend } from '../src/data/backend.ts'
import { quietServices } from './app.tsx'

export const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'

interface FakePush {
  permission?: NotificationPermission
  /** What the person taps when asked. */
  answer?: NotificationPermission
  userAgent?: string
  /** Opened from the Home Screen. */
  installed?: boolean
  /** Browsers without web push. */
  missing?: boolean
}

/** A browser that can, or can't, receive web push. */
export function fakePush({ permission = 'default', answer = 'granted', userAgent, installed = false, missing = false }: FakePush = {}) {
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BAAB')
  if (userAgent) vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  Object.defineProperty(navigator, 'standalone', { value: installed, configurable: true })
  const current = { sub: null as null | { endpoint: string; unsubscribe(): Promise<boolean> }, made: 0 }
  const pushManager = {
    getSubscription: async () => current.sub,
    subscribe: vi.fn(async () => {
      const endpoint = `https://web.push.apple.com/${++current.made}`
      current.sub = {
        endpoint,
        options: { applicationServerKey: new Uint8Array([4, 0, 1]).buffer },
        toJSON: () => ({ endpoint, keys: { p256dh: 'k', auth: 'a' } }),
        unsubscribe: async () => {
          current.sub = null
          return true
        },
      } as never
      return current.sub
    }),
  }
  const container = Object.assign(new EventTarget(), { ready: Promise.resolve({ pushManager }) })
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true })
  const requestPermission = vi.fn(async () => (FakeNotification.permission = answer))
  const FakeNotification = { permission, requestPermission }
  if (missing) {
    vi.stubGlobal('Notification', undefined)
    vi.stubGlobal('PushManager', undefined)
  } else {
    vi.stubGlobal('Notification', FakeNotification)
    vi.stubGlobal('PushManager', class {})
  }
  return { requestPermission, pushManager, container, current }
}

export function recordingBackend() {
  const calls: string[] = []
  const backend: Backend = {
    ...quietServices.backend(''),
    registerDevice: async (d) => void calls.push(`register ${d.endpoint}`),
    removeDevice: async (endpoint) => void calls.push(`remove ${endpoint}`),
    testReminder: async () => void calls.push('test'),
  }
  return { calls, backend, services: { ...quietServices, backend: () => backend } }
}
