import type { Backend, OpResult, PullResult } from '../../src/data/backend.ts'
import type { TestDb } from './pg.ts'

/** The app's backend, talking straight to a test database. */
export function pgBackend(db: TestDb, userId: string): Backend {
  return {
    async push(device, ops) {
      const [row] = await db.as(userId).query<{ r: OpResult[] }>('select apply_ops($1, $2) as r', [device, JSON.stringify(ops)])
      return row.r
    },
    async pull(rev) {
      const [row] = await db.as(userId).query<{ r: PullResult }>('select pull_since($1) as r', [rev])
      return row.r
    },
    onRemoteChange: () => () => {},
  }
}
