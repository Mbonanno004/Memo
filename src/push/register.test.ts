import { afterEach, expect, test, vi } from 'vitest'
import { fakePush, IPHONE, recordingBackend } from '../../tests/push.ts'
import { enablePush, forgetPush, pushState, refreshPush } from './register.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('an iPhone browser tab has to be added to the Home Screen first', () => {
  fakePush({ userAgent: IPHONE, missing: true })
  expect(pushState()).toBe('needs_install')
  fakePush({ userAgent: IPHONE, installed: true })
  expect(pushState()).toBe('ask')
})

test('an iPad that says it is a Mac counts too', () => {
  fakePush({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', missing: true })
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true })
  expect(pushState()).toBe('needs_install')
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true })
  expect(pushState()).toBe('unsupported')
})

test('knows whether reminders are on or blocked', () => {
  fakePush({ permission: 'granted' })
  expect(pushState()).toBe('on')
  fakePush({ permission: 'denied' })
  expect(pushState()).toBe('blocked')
})

test('turning on asks, subscribes, and tells the server', async () => {
  const { requestPermission } = fakePush()
  const { calls, backend } = recordingBackend()
  await enablePush(backend)
  expect(requestPermission).toHaveBeenCalledOnce()
  expect(calls).toEqual(['register https://web.push.apple.com/1'])
  expect(pushState()).toBe('on')
})

test('saying no registers nothing', async () => {
  const { pushManager } = fakePush({ answer: 'denied' })
  const { calls, backend } = recordingBackend()
  await enablePush(backend)
  expect(pushManager.subscribe).not.toHaveBeenCalled()
  expect(calls).toEqual([])
})

test('opening Memo registers again, with a new subscription if the old one is gone', async () => {
  const { current, requestPermission } = fakePush({ permission: 'granted' })
  const { calls, backend } = recordingBackend()
  await refreshPush(backend)
  await refreshPush(backend)
  current.sub = null
  await refreshPush(backend)
  expect(calls).toEqual(['register https://web.push.apple.com/1', 'register https://web.push.apple.com/1', 'register https://web.push.apple.com/2'])
  expect(requestPermission).not.toHaveBeenCalled()
})

test('opening Memo never asks by itself', async () => {
  const { requestPermission } = fakePush()
  const { calls, backend } = recordingBackend()
  await refreshPush(backend)
  expect(requestPermission).not.toHaveBeenCalled()
  expect(calls).toEqual([])
})

test('leaving unsubscribes even when the server cannot be reached', async () => {
  const { current } = fakePush({ permission: 'granted' })
  const { calls, backend } = recordingBackend()
  await refreshPush(backend)
  await forgetPush({ ...backend, removeDevice: () => Promise.reject(new TypeError('offline')) })
  expect(current.sub).toBeNull()
  await refreshPush(backend)
  await forgetPush(backend)
  expect(calls.at(-1)).toBe('remove https://web.push.apple.com/2')
})
