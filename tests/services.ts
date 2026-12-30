import type { AuthApi, Services } from '../src/auth/services.ts'
import { WrongPasswordError } from '../src/auth/services.ts'
import type { Backend } from '../src/data/backend.ts'
import { pgBackend } from './db/pgBackend.ts'
import type { TestDb } from './db/pg.ts'

export const PASSWORD = 'correct horse'

/** Accounts by email, all with the same password, on a test database. */
export function testServices(db: TestDb, accounts: Record<string, string>, wrap: (b: Backend) => Backend = (b) => b) {
  const recovery = new Set<(userId: string) => void>()
  const calls = { reset: [] as string[], newPassword: [] as string[], signOut: 0 }
  const auth: AuthApi = {
    async signIn(email, password) {
      if (password !== PASSWORD || !accounts[email]) throw new WrongPasswordError()
      return accounts[email]
    },
    requestReset: async (email) => void calls.reset.push(email),
    setPassword: async (password) => void calls.newPassword.push(password),
    signOut: async () => void calls.signOut++,
    onRecovery(callback) {
      recovery.add(callback)
      return () => recovery.delete(callback)
    },
  }
  const services: Services = { auth, backend: (userId) => wrap(pgBackend(db, userId)) }
  return { services, calls, recover: (userId: string) => recovery.forEach((r) => r(userId)) }
}
