import { randomUUID } from 'node:crypto'
import { beforeAll, expect, test } from 'vitest'
import { device, op } from './device.ts'
import { createTestDb, type TestDb } from './pg.ts'

let db: TestDb
let alice: string
let bob: string
const list = randomUUID()
const task = randomUUID()
let tables: string[]

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.addUser()
  bob = await db.addUser()
  const statuses = await device(db, alice).status(
    op('places', list, { kind: 'list', name: 'Errands' }),
    op('tasks', task, { place_id: list, title: 'Alice only' }),
  )
  expect(statuses).toEqual(['ok', 'ok'])
  tables = (await db.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public'`)).map((r) => r.t)
})

test('every table has row-level security on', async () => {
  expect(tables.length).toBeGreaterThan(5)
  const off = await db.query(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
  )
  expect(off).toEqual([])
})

test("another person sees none of someone's rows", async () => {
  for (const table of tables) {
    const rows = await db
      .as(bob)
      .query<{ n: number }>(`select count(*)::int as n from ${table} where owner = $1`, [alice])
      .catch((e: Error) => {
        expect(e.message).toMatch(/permission denied/)
        return [{ n: 0 }]
      })
    expect(rows[0].n, table).toBe(0)
  }
})

test('nobody writes to a table directly', async () => {
  for (const table of tables) {
    for (const who of [db.as(alice), db.as(bob), db.asRole('anon')]) {
      await expect(who.query(`insert into ${table} (owner) values ($1)`, [bob]), table).rejects.toThrow(/permission denied/)
      await expect(who.query(`update ${table} set owner = $1`, [bob]), table).rejects.toThrow(/permission denied/)
      await expect(who.query(`delete from ${table}`), table).rejects.toThrow(/permission denied/)
    }
  }
})

test("changes to someone else's rows are refused", async () => {
  const theirs = device(db, bob)
  expect(await theirs.status(op('tasks', task, { title: 'Hacked' }))).toEqual(['refused'])
  expect(await theirs.status(op('tasks', randomUUID(), { place_id: list, title: 'Planted' }))).toEqual(['refused'])
  expect(await theirs.status(op('sections', randomUUID(), { place_id: list, name: 'Planted', color: 'blue' }))).toEqual(['refused'])
  expect(await theirs.status(op('settings', alice, { week_start: 0 }))).toEqual(['refused'])
  const rows = (await device(db, alice).pull()).tasks
  expect(rows.map((t: { title: string }) => t.title)).toEqual(['Alice only'])
})

test('a pull holds only your own rows and no internal columns', async () => {
  const pulled = await device(db, bob).pull()
  expect(pulled.places.map((p: { name: string }) => p.name)).toEqual(['Inbox'])
  expect(pulled.tasks).toEqual([])
  expect(Object.keys(pulled.places[0])).not.toContain('owner')
  expect(Object.keys(pulled.places[0])).not.toContain('seen')
})

test('signed-out visitors can call nothing', async () => {
  const names = await db.query<{ f: string }>(
    `select p.oid::regprocedure::text as f from pg_proc p where pronamespace = 'public'::regnamespace
     and has_function_privilege('anon', p.oid, 'execute')`,
  )
  expect(names).toEqual([])
  await expect(db.asRole('anon').query('select pull_since(0)')).rejects.toThrow(/permission denied/)
})
