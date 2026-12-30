import type { Table } from 'dexie'
import type { Rows, TableName } from './backend.ts'
import type { MemoDb } from './db.ts'

/** Postgres can't store half an emoji or a null character, which pasted text can hold. */
function clean<T extends object>(row: T): T {
  const text = (v: unknown) => (typeof v === 'string' ? v.replaceAll('\0', '').toWellFormed() : v)
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, text(v)])) as T
}

/** Saves a change on the device and lines it up to be sent, both or neither. */
export async function mutate<T extends TableName>(
  db: MemoDb,
  table: T,
  rowId: string,
  edit: Partial<Rows[T]>,
): Promise<void> {
  const patch = clean(edit)
  await db.transaction('rw', db[table], db.ops, async () => {
    const rows = db[table] as unknown as Table<Rows[T], string>
    const row = await rows.get(rowId)
    if (!row) throw new Error(`${table} has no row ${rowId}`)
    await rows.put({ ...row, ...patch })
    await queue(db, table, rowId, patch, row.rev)
  })
}

export async function insert<T extends TableName>(db: MemoDb, table: T, made: Rows[T]): Promise<void> {
  const row = clean(made)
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
