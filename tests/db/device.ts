import { randomUUID } from 'node:crypto'
import type { TestDb } from './pg.ts'

export type Patch = Record<string, unknown>
export interface Op {
  id: string
  table: string
  row_id: string
  patch: Patch
  base_rev: number
  at: string
}

export const op = (table: string, row_id: string, patch: Patch, base_rev = 0, at = new Date().toISOString()): Op => ({
  id: randomUUID(),
  table,
  row_id,
  patch,
  base_rev,
  at,
})

/** One of a person's devices, talking to the database the way the app does. */
export function device(db: TestDb, userId: string) {
  const id = randomUUID()
  const apply = async (...ops: Op[]) => {
    const [row] = await db.as(userId).query<{ r: { id: string; status: string; reason?: string }[] }>(
      'select apply_ops($1, $2) as r',
      [id, JSON.stringify(ops)],
    )
    return row.r
  }
  return {
    id,
    apply,
    status: async (...ops: Op[]) => (await apply(...ops)).map((r) => r.status),
    pull: async (rev = 0) => {
      const [row] = await db.as(userId).query<{ r: Record<string, any> }>('select pull_since($1) as r', [rev])
      return row.r
    },
  }
}
