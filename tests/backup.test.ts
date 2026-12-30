import { randomUUID } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'
import { runBackup, TABLES, type Backup, type BackupTable } from '../api/_backup.ts'
import { restore } from '../scripts/_restore.ts'
import { device, op } from './db/device.ts'
import { createTestDb, type TestDb } from './db/pg.ts'

type Row = Record<string, unknown>
let files: Map<string, string>
let ping: ReturnType<typeof vi.fn<() => Promise<void>>>
const blob = {
  put: async (path: string, body: string) => void files.set(path, body),
  list: async (prefix: string) => [...files.keys()].filter((f) => f.startsWith(prefix)),
  remove: async (paths: string[]) => paths.forEach((p) => files.delete(p)),
}
beforeEach(() => {
  files = new Map()
  ping = vi.fn(async () => {})
})

const nothing = async () => []
const file = (day: number) => `backups/2027-01-${String(day).padStart(2, '0')}.json`

/** Reads as the backup job does, through the server's own role. */
const reader = (db: TestDb) => async (table: BackupTable, key: string, after: unknown, limit: number) =>
  (
    await db.asRole('service_role').query<{ r: Row }>(
      `select to_jsonb(t) as r from public.${table} t where $1::text is null or ${key}::text > $1::text order by ${key}::text limit ${limit}`,
      [after === null ? null : String(after)],
    )
  ).map(({ r }) => r)

async function person(db: TestDb) {
  const user = await db.addUser()
  const mine = device(db, user)
  const at = '2027-01-10T12:00:00Z'
  const [semester, bio, lab] = [randomUUID(), randomUUID(), randomUUID()]
  await mine.apply(
    op('places', semester, { kind: 'semester', name: 'Spring' }, 0, at),
    op('sections', bio, { place_id: semester, name: 'Biology 101', color: 'teal' }, 0, at),
    op('tasks', lab, { place_id: semester, section_id: bio, title: 'Lab', due_date: '2099-03-02', reminders: [{ type: 'evening_before', at: '18:00' }] }, 0, at),
  )
  await mine.apply(op('tasks', lab, { title: 'Lab 1' }, 0, '2027-01-10T12:01:00Z'))
  return user
}
async function contents(db: TestDb) {
  const all: Record<string, unknown> = {}
  for (const t of TABLES) all[t] = (await db.query<{ r: Row }>(`select to_jsonb(t) as r from public.${t} t order by to_jsonb(t)::text`)).map(({ r }) => r)
  return all
}
async function takeBackup(db: TestDb) {
  await runBackup({ readTable: reader(db), blob, ping, today: '2027-01-15' })
  return JSON.parse(files.get(file(15))!) as Backup
}

test('reads every table to the end, a thousand rows at a time', async () => {
  const rows: Row[] = Array.from({ length: 2500 }, (_, i) => ({ id: i + 1 }))
  const readTable = vi.fn(async (table: string, key: string, after: unknown, limit: number) =>
    table === 'tasks' ? rows.filter((r) => after === null || (r[key] as number) > (after as number)).slice(0, limit) : [],
  )
  await runBackup({ readTable, blob, ping, today: '2027-01-15' })
  const saved = JSON.parse(files.get(file(15))!)
  expect(saved).toMatchObject({ version: 1, taken_at: expect.any(String) })
  expect(saved.tables.tasks).toEqual(rows)
  expect(Object.keys(saved.tables).sort()).toEqual(['owner_revs', 'places', 'sections', 'settings', 'task_history', 'tasks'])
  expect(readTable.mock.calls.filter(([t]) => t === 'tasks').map((c) => c[3])).toEqual([1000, 1000, 1000])
  expect(ping).toHaveBeenCalledOnce()
})

test('keeps the last 30 and touches nothing else', async () => {
  for (let day = 1; day <= 30; day++) files.set(file(day), '{}')
  files.set('other/2020-01-01.json', '{}')
  files.set('backups/keep-me.json', '{}')
  await runBackup({ readTable: nothing, blob, ping, today: '2027-01-31' })
  expect(files.has(file(1))).toBe(false)
  expect(files.has(file(2))).toBe(true)
  expect(files.has(file(31))).toBe(true)
  expect(files.has('other/2020-01-01.json')).toBe(true)
  expect(files.has('backups/keep-me.json')).toBe(true)
})

test('a failure removes nothing and does not report success', async () => {
  for (let day = 1; day <= 30; day++) files.set(file(day), '{}')
  const broken = async () => Promise.reject(new Error('down'))
  await expect(runBackup({ readTable: broken, blob, ping, today: '2027-01-31' })).rejects.toThrow('down')
  await expect(runBackup({ readTable: nothing, blob: { ...blob, put: broken }, ping, today: '2027-01-31' })).rejects.toThrow('down')
  expect(files.size).toBe(30)
  expect(ping).not.toHaveBeenCalled()
})

test('a backup restores to the same rows, for the same people', async () => {
  const [from, to] = await Promise.all([createTestDb(), createTestDb()])
  const users = [await person(from), await person(from)]
  const backup = await takeBackup(from)
  expect(backup.tables.task_history.length).toBeGreaterThan(0)
  await to.query('insert into auth.users (id) values ($1), ($2)', users)
  await restore(to.query, backup)
  expect(await contents(to)).toEqual(await contents(from))
  expect(await to.query('select 1 from reminders')).toHaveLength(2)
  // Later edits still work.
  const [{ id, rev }] = await to.query<{ id: string; rev: number }>('select id, rev from tasks where owner = $1', [users[0]])
  const [result] = await device(to, users[0]).apply(op('tasks', id, { title: 'Lab 2' }, rev, '2027-01-20T12:00:00Z'))
  expect(result.status).toBe('ok')
}, 20_000)

test('one person can move to a new account', async () => {
  const [from, to] = await Promise.all([createTestDb(), createTestDb()])
  await person(from)
  const backup = await takeBackup(from)
  const user = await to.addUser()
  await restore(to.query, backup)
  expect(await to.query('select owner, title from tasks')).toEqual([{ owner: user, title: 'Lab 1' }])
  expect(await to.query('select id from settings')).toEqual([{ id: user }])

  await expect(restore(to.query, backup)).rejects.toThrow('already has')
  await to.query('delete from tasks')
  await expect(restore(to.query, backup)).rejects.toThrow('already has')
}, 20_000)

test('refuses when it cannot tell whose rows are whose', async () => {
  const [from, to] = await Promise.all([createTestDb(), createTestDb()])
  await person(from)
  await person(from)
  const backup = await takeBackup(from)
  await to.addUser()
  await expect(restore(to.query, backup)).rejects.toThrow('account')
  await expect(restore(to.query, { ...backup, version: 2 as 1 })).rejects.toThrow('version')
}, 20_000)
