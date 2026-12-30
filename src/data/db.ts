import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Place, Section, Settings, Task } from '../domain/types.ts'
import type { Op } from './backend.ts'

export type StoredOp = Op & { seq: number }
export type RefusedOp = Op & { reason: string }

export class MemoDb extends Dexie {
  places!: EntityTable<Place, 'id'>
  sections!: EntityTable<Section, 'id'>
  tasks!: EntityTable<Task, 'id'>
  settings!: EntityTable<Settings, 'id'>
  /** Changes waiting to be sent, oldest first. */
  ops!: EntityTable<StoredOp, 'seq'>
  refused!: EntityTable<RefusedOp, 'id'>
  meta!: Table<unknown, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      places: 'id',
      sections: 'id, place_id',
      tasks: 'id, place_id, section_id',
      settings: 'id',
      ops: '++seq, id',
      refused: 'id',
      meta: '',
    })
  }
}

/** Each account has its own database, so one person's tasks never show for another. */
export const dbName = (userId: string) => `memo-${userId}`
export const openDb = (userId: string) => new MemoDb(dbName(userId))

export async function deviceId(db: MemoDb): Promise<string> {
  return db.transaction('rw', db.meta, async () => {
    const saved = (await db.meta.get('deviceId')) as string | undefined
    if (saved) return saved
    const id = crypto.randomUUID()
    await db.meta.put(id, 'deviceId')
    return id
  })
}
