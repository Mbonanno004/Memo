import type { Table } from 'dexie'
import type { Rows, TableName } from './backend.ts'
import type { MemoDb } from './db.ts'

/** Saves a change on the device and lines it up to be sent, both or neither. */
export async function mutate<T extends TableName>(
  db: MemoDb,
  table: T,
  rowId: string,
  patch: Partial<Rows[T]>,
): Promise<void> {
  await db.transaction('rw', db[table], db.ops, async () => {
    const rows = db[table] as unknown as Table<Rows[T], string>
    const row = await rows.get(rowId)
    if (!row) throw new Error(`${table} has no row ${rowId}`)
    await rows.put({ ...row, ...patch })
    await queue(db, table, rowId, patch, row.rev)
  })
}

export async function insert<T extends TableName>(db: MemoDb, table: T, row: Rows[T]): Promise<void> {
  await db.transaction('rw', db[table], db.ops, async () => {
    await (db[table] as unknown as Table<Rows[T], string>).add(row)
    const { id, rev: _rev, deleted_at: _deleted, ...patch } = row
    delete (patch as { is_inbox?: boolean }).is_inbox
    await queue(db, table, id, patch, 0)
  })
}

async function queue(db: MemoDb, table: TableName, row_id: string, patch: object, base_rev: number) {
  await db.ops.add({
    id: crypto.randomUUID(),
    table,
    row_id,
    patch: patch as Record<string, unknown>,
    base_rev,
    at: new Date().toISOString(),
  })
}
