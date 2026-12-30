import { WrongPasswordError, type Services } from '../auth/services.ts'
import type { Backend } from './backend.ts'

/** Talks to e2e/server.ts. Only builds made with --mode test use this. */
export function testServices(url: string): Services {
  const post = async (path: string, body: unknown) => {
    const response = await fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (response.status === 401) throw new WrongPasswordError()
    if (!response.ok) throw new Error(await response.text())
    return response.json()
  }
  return {
    auth: {
      signIn: async (email, password) => (await post('/sign-in', { email, password })).userId,
      requestReset: async () => {},
      setPassword: async () => {},
      signOut: async () => {},
      onRecovery: () => () => {},
    },
    backend: (userId): Backend => ({
      push: (device, ops) => post('/push', { userId, device, ops }),
      pull: (rev) => post('/pull', { userId, rev }),
      registerDevice: async () => {},
      removeDevice: async () => {},
      testReminder: async () => {},
      onRemoteChange(callback) {
        const timer = setInterval(callback, 1000)
        return () => clearInterval(timer)
      },
    }),
  }
}
