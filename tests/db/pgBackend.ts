import { isUnreadable, UnreadableError, type Backend, type OpResult, type PullResult } from '../../src/data/backend.ts'
import type { TestDb } from './pg.ts'

/** The app's backend, talking straight to a test database. */
export function pgBackend(db: TestDb, userId: string): Backend {
  return {
    async push(device, ops) {
      try {
        const [row] = await db.as(userId).query<{ r: OpResult[] }>('select apply_ops($1, $2) as r', [device, JSON.stringify(ops)])
        return row.r
      } catch (error) {
        throw isUnreadable((error as { code?: string }).code) ? new UnreadableError(String(error)) : error
      }
    },
    async pull(rev) {
      const [row] = await db.as(userId).query<{ r: PullResult }>('select pull_since($1) as r', [rev])
      return row.r
    },
    async registerDevice(d) {
      await db.as(userId).query('select register_device($1, $2, $3, $4)', [d.endpoint, d.p256dh, d.auth, 'test'])
    },
    async removeDevice(endpoint) {
      await db.as(userId).query('select remove_device($1)', [endpoint])
    },
    async testReminder() {
      await db.as(userId).query('select test_reminder()')
    },
    onRemoteChange: () => () => {},
  }
}
