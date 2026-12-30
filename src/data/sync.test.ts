import { randomUUID } from 'node:crypto'
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { createTestDb, type TestDb } from '../../tests/db/pg.ts'
import { pgBackend } from '../../tests/db/pgBackend.ts'
import * as actions from './actions.ts'
import { SignedOutError, TABLES, type Backend } from './backend.ts'
import { MemoDb } from './db.ts'
import { createSync, discardRefused, retryRefused } from './sync.ts'

let server: TestDb
let user: string

beforeAll(async () => {
  server = await createTestDb()
})
beforeEach(async () => {
  user = await server.addUser()
})
afterEach(() => vi.unstubAllGlobals())

function newDevice(wrap: (b: Backend) => Backend = (b) => b) {
  const db = new MemoDb(randomUUID())
  const sync = createSync(db, wrap(pgBackend(server, user)))
  return { db, sync }
}

const snapshot = async (db: MemoDb) =>
  Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db[t].orderBy('id').toArray()])))
const inboxOf = async (db: MemoDb) => (await db.places.toArray()).find((p) => p.is_inbox)!.id
const titles = async (db: MemoDb) => (await db.tasks.toArray()).filter((t) => !t.deleted_at).map((t) => t.title).sort()

test('a second device gets everything', async () => {
  const phone = newDevice()
  const mac = newDevice()
  await phone.sync.now()
  await actions.addTask(phone.db, { title: 'Lab', place_id: await inboxOf(phone.db) })
  await phone.sync.now()
  await mac.sync.now()
  expect(await titles(mac.db)).toEqual(['Lab'])
  expect(await snapshot(mac.db)).toEqual(await snapshot(phone.db))
  expect(phone.sync.status.get()).toEqual({ state: 'idle', waiting: 0, refused: 0 })
})

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('both devices end identical after conflicting offline edits', async () => {
  for (let seed = 1; seed <= 200; seed++) {
    user = await server.addUser()
    const rand = random(seed)
    const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)]
    const devices = [newDevice(), newDevice()]
    for (const d of devices) await d.sync.now()
    const list = await actions.addPlace(devices[0].db, { kind: 'list', name: 'Errands' })
    for (const d of devices) await d.sync.now()
    const inbox = await inboxOf(devices[0].db)
    /** The last thing each device did to each task, and whether it had synced since. */
    const unseenEdit = new Set<string>()
    const seenBy = devices.map(() => new Map<string, 'edit' | 'delete'>())

    for (let step = 0; step < 14; step++) {
      const which = rand() < 0.5 ? 0 : 1
      const { db, sync } = devices[which]
      const open = (await db.tasks.toArray()).filter((t) => !t.deleted_at)
      const kind = pick(['add', 'edit', 'edit', 'move', 'done', 'delete', 'sync'])
      if (kind === 'sync') {
        await sync.now()
        seenBy[which].clear()
      } else if (kind === 'add' || !open.length) {
        const place_id = (await db.places.get(list))!.deleted_at ? inbox : pick([inbox, list])
        await actions.addTask(db, { title: `t${step}`, place_id })
      } else {
        const task = pick(open)
        if (kind === 'edit') await actions.editTask(db, task.id, { title: `e${step}-${which}` })
        if (kind === 'move') await actions.moveTask(db, task.id, { place_id: pick([inbox, list]), section_id: null })
        if (kind === 'done') await actions.setDone(db, task.id, !task.completed_at)
        if (kind === 'delete') await actions.deleteTask(db, task.id)
        seenBy[which].set(task.id, kind === 'delete' ? 'delete' : 'edit')
      }
    }
    // Neither device has synced these yet, so an edit on one must beat a delete on the other.
    for (const [id, last] of seenBy[0]) {
      const other = seenBy[1].get(id)
      if (other && last !== other) unseenEdit.add(id)
    }
    for (let round = 0; round < 2; round++) for (const d of devices) await d.sync.now()

    const [a, b] = await Promise.all(devices.map((d) => snapshot(d.db)))
    expect(a, `seed ${seed}`).toEqual(b)
    for (const d of devices) {
      expect(await d.db.ops.count(), `seed ${seed}`).toBe(0)
      expect(await d.db.refused.count(), `seed ${seed}`).toBe(0)
    }
    for (const id of unseenEdit) expect((await devices[0].db.tasks.get(id))!.deleted_at, `seed ${seed} ${id}`).toBeNull()
  }
}, 120_000)

test('an edit made while a push is on its way is not overwritten', async () => {
  let during: (() => Promise<unknown>) | null = null
  const phone = newDevice((b) => ({
    ...b,
    async push(device, ops) {
      const result = await b.push(device, ops)
      await during?.()
      during = null
      return result
    },
  }))
  await phone.sync.now()
  const id = await actions.addTask(phone.db, { title: 'First', place_id: await inboxOf(phone.db) })
  during = () => actions.editTask(phone.db, id, { title: 'Second' })
  await phone.sync.now()
  expect((await phone.db.tasks.get(id))!.title).toBe('Second')
  await phone.sync.now()
  const mac = newDevice()
  await mac.sync.now()
  expect(await titles(mac.db)).toEqual(['Second'])
})

test('a lost reply is safe', async () => {
  let lose = false
  const phone = newDevice((b) => ({
    ...b,
    async push(device, ops) {
      const result = await b.push(device, ops)
      if (lose) {
        lose = false
        throw new TypeError('network')
      }
      return result
    },
  }))
  await phone.sync.now()
  await actions.addTask(phone.db, { title: 'Once', place_id: await inboxOf(phone.db) })
  lose = true
  await phone.sync.now()
  expect(phone.sync.status.get()).toMatchObject({ state: 'error', waiting: 1 })
  await phone.sync.now()
  expect(phone.sync.status.get()).toMatchObject({ state: 'idle', waiting: 0 })
  const mac = newDevice()
  await mac.sync.now()
  expect(await titles(mac.db)).toEqual(['Once'])
})

test('a refused change is set aside, the rest go through, and the row returns to the true version', async () => {
  const phone = newDevice()
  await phone.sync.now()
  const inbox = await inboxOf(phone.db)
  const id = await actions.addTask(phone.db, { title: 'Good', place_id: inbox })
  await phone.sync.now()
  await actions.editTask(phone.db, id, { title: 'x'.repeat(600) })
  const bad = await actions.addTask(phone.db, { title: 'y'.repeat(600), place_id: inbox })
  await actions.addTask(phone.db, { title: 'Also good', place_id: inbox })
  await phone.sync.now()
  expect(await titles(phone.db)).toEqual(['Also good', 'Good'])
  expect(await phone.db.tasks.get(bad)).toBeUndefined()
  expect(phone.sync.status.get()).toEqual({ state: 'idle', waiting: 0, refused: 2 })
  expect((await phone.db.refused.toArray()).map((r) => r.reason)).toEqual(['title_length', 'title_length'])

  const mine = (await phone.db.refused.toArray()).find((r) => r.row_id === bad)!
  await phone.db.refused.update(mine.id, { patch: { ...mine.patch, title: 'Short now' } })
  await retryRefused(phone.db, mine.id)
  expect(await titles(phone.db)).toContain('Short now')
  await phone.sync.now()
  await discardRefused(phone.db, (await phone.db.refused.toArray())[0].id)
  const mac = newDevice()
  await mac.sync.now()
  expect(await titles(mac.db)).toEqual(['Also good', 'Good', 'Short now'])
  await phone.sync.now()
  expect(phone.sync.status.get()).toEqual({ state: 'idle', waiting: 0, refused: 0 })
})

test('two tabs push once', async () => {
  const queues = new Map<string, Promise<unknown>>()
  vi.stubGlobal('navigator', {
    onLine: true,
    locks: {
      request: (name: string, run: () => Promise<unknown>) => {
        const next = (queues.get(name) ?? Promise.resolve()).then(run)
        queues.set(name, next.catch(() => {}))
        return next
      },
    },
  })
  const pushed: string[] = []
  const spy = (b: Backend): Backend => ({
    ...b,
    push: (device, ops) => {
      pushed.push(...ops.map((o) => o.id))
      return b.push(device, ops)
    },
  })
  const db = new MemoDb(randomUUID())
  const tabs = [1, 2].map(() => createSync(db, spy(pgBackend(server, user))))
  await tabs[0].now()
  await actions.addTask(db, { title: 'One', place_id: await inboxOf(db) })
  await Promise.all(tabs.map((t) => t.now()))
  expect(pushed).toHaveLength(1)
})

test('a long queue goes in batches', async () => {
  const sizes: number[] = []
  const phone = newDevice((b) => ({
    ...b,
    push: (device, ops) => {
      sizes.push(ops.length)
      return b.push(device, ops)
    },
  }))
  await phone.sync.now()
  const place_id = await inboxOf(phone.db)
  await actions.addTasks(phone.db, Array.from({ length: 1200 }, (_, i) => ({ title: `t${i}`, place_id })))
  await phone.sync.now()
  expect(sizes).toEqual([200, 200, 200, 200, 200, 200])
}, 20_000)

test('a refused sign-in keeps every change', async () => {
  let out = false
  const phone = newDevice((b) => ({
    ...b,
    push: (d, ops) => (out ? Promise.reject(new SignedOutError()) : b.push(d, ops)),
  }))
  await phone.sync.now()
  await actions.addTask(phone.db, { title: 'Kept', place_id: await inboxOf(phone.db) })
  out = true
  await phone.sync.now()
  expect(phone.sync.status.get()).toEqual({ state: 'signed_out', waiting: 1, refused: 0 })
})

test('once started, it sends changes by itself and stops when told', async () => {
  const phone = newDevice()
  phone.sync.start()
  await vi.waitFor(async () => expect(await phone.db.places.count()).toBe(1))
  await actions.addTask(phone.db, { title: 'Auto', place_id: await inboxOf(phone.db) })
  await vi.waitFor(async () => expect(await phone.db.ops.count()).toBe(0), { timeout: 3000 })
  phone.sync.stop()
  await actions.addTask(phone.db, { title: 'Later', place_id: await inboxOf(phone.db) })
  await new Promise((r) => setTimeout(r, 600))
  expect(await phone.db.ops.count()).toBe(1)
})

test('a change the server cannot read is set aside, and the rest go through', async () => {
  const phone = newDevice()
  await phone.sync.now()
  const place_id = await inboxOf(phone.db)
  await actions.addTask(phone.db, { title: 'Before', place_id })
  const bad = await actions.addTask(phone.db, { title: 'Bad', place_id })
  // Straight into the queue, past the cleaning that normally prevents this.
  await phone.db.ops.toCollection().modify((op) => {
    if (op.row_id === bad) op.patch = { ...op.patch, title: 'half \ud83e' }
  })
  await actions.addTask(phone.db, { title: 'After', place_id })
  await phone.sync.now()
  expect(phone.sync.status.get()).toEqual({ state: 'idle', waiting: 0, refused: 1 })
  expect(await titles(phone.db)).toEqual(['After', 'Before'])
})

test('text the server cannot store is cleaned before it is saved', async () => {
  const phone = newDevice()
  await phone.sync.now()
  await actions.addTask(phone.db, { title: 'Lab \ud83e\u0000!', place_id: await inboxOf(phone.db) })
  await phone.sync.now()
  expect(phone.sync.status.get()).toEqual({ state: 'idle', waiting: 0, refused: 0 })
  expect(await titles(phone.db)).toEqual(['Lab \ufffd!'])
})

test('saving a form sends only what changed', async () => {
  const phone = newDevice()
  const mac = newDevice()
  await phone.sync.now()
  const id = await actions.addPlace(phone.db, { kind: 'list', name: 'Errands' })
  await phone.sync.now()
  await mac.sync.now()
  await actions.editPlace(mac.db, id, { name: 'Errands', reminders: [{ type: 'before', minutes: 30 }] })
  await actions.editPlace(phone.db, id, { name: 'Shopping', reminders: null })
  for (const d of [mac, phone, mac]) await d.sync.now()
  expect(await mac.db.places.get(id)).toMatchObject({ name: 'Shopping', reminders: [{ type: 'before', minutes: 30 }] })
})
