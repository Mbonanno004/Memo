import { TABLES, type Backup } from '../api/_backup.ts'

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>

/** Fills a new database from a backup. Run it in a transaction, so that a failure leaves nothing behind. */
export async function restore(query: Query, backup: Backup): Promise<void> {
  if (backup.version !== 1) throw new Error("This backup's version is newer than this script.")
  const used = await query('(select id from public.tasks limit 1) union all (select id from public.places where not is_inbox limit 1)')
  if (used.length) throw new Error('This database already has tasks or lists. Restore only into a new one.')

  let tables = backup.tables
  const owners = tables.owner_revs.map((r) => String(r.owner))
  const accounts = (await query<{ id: string }>('select id from auth.users')).map((r) => r.id)
  if (!owners.every((o) => accounts.includes(o))) {
    if (owners.length !== 1 || accounts.length !== 1) {
      throw new Error('Make the same accounts first, with the same IDs. With one person, one new account is enough.')
    }
    tables = JSON.parse(JSON.stringify(tables).replaceAll(owners[0], accounts[0]))
  }

  // Each account starts with an Inbox and settings, which the backup's own replace.
  for (const table of ['settings', 'places', 'owner_revs']) {
    await query(`delete from public.${table} where owner = any (select o::uuid from jsonb_array_elements_text($1::text::jsonb) o)`, [
      JSON.stringify(tables.owner_revs.map((r) => r.owner)),
    ])
  }
  // Backwards, so that a list is there before its tasks.
  for (const table of TABLES.toReversed()) {
    await query(
      `insert into public.${table} overriding system value
       select * from jsonb_populate_recordset(null::public.${table}, $1::text::jsonb)`,
      [JSON.stringify(tables[table])],
    )
  }
  await query(`select setval(pg_get_serial_sequence('public.task_history', 'id'), (select coalesce(max(id), 0) + 1 from public.task_history), false)`)
  await query('select private.refresh_reminders(id, private.memo_now()) from public.tasks')
}
