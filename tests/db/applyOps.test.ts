import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { device, op } from './device.ts'
import { createTestDb, type TestDb } from './pg.ts'

let db: TestDb
let user: string
let phone: ReturnType<typeof device>
let mac: ReturnType<typeof device>
let semester: string
let biology: string
let task: string

beforeAll(async () => {
  db = await createTestDb()
})

beforeEach(async () => {
  user = await db.addUser()
  phone = device(db, user)
  mac = device(db, user)
  semester = randomUUID()
  biology = randomUUID()
  task = randomUUID()
  expect(
    await phone.status(
      op('places', semester, { kind: 'semester', name: 'Spring', start_date: '2027-01-20', end_date: '2027-05-07' }),
      op('sections', biology, { place_id: semester, name: 'Biology 101', color: 'teal' }),
      op('tasks', task, { place_id: semester, section_id: biology, title: 'Lab', created_at: '2027-01-19T12:00:00.000Z' }),
    ),
  ).toEqual(['ok', 'ok', 'ok'])
})

const row = async (table: string, id: string) =>
  (await phone.pull())[table].find((r: { id: string }) => r.id === id)
const currentRev = async (table = 'tasks', id = task) => (await row(table, id)).rev as number
const now = () => new Date().toISOString()

test('a new account has an Inbox and settings', async () => {
  const pulled = await phone.pull()
  const inbox = pulled.places.find((p: { is_inbox: boolean }) => p.is_inbox)
  expect(inbox).toMatchObject({ kind: 'list', name: 'Inbox', deleted_at: null })
  expect(pulled.settings).toEqual([
    expect.objectContaining({
      id: user,
      pins: [{ type: 'place', id: inbox.id }],
      opening: { type: 'place', id: inbox.id },
      week_start: 1,
      home_tz: null,
      reminder_defaults: {
        semester: [{ type: 'evening_before', at: '18:00' }, { type: 'before', minutes: 60 }],
        other: [],
      },
    }),
  ])
})

test('rows come back in the shape they were sent', async () => {
  await phone.apply(op('tasks', task, { due_date: '2027-02-01', due_time: '17:00', due_tz: 'America/New_York' }))
  expect(await row('tasks', task)).toEqual({
    id: task, rev: expect.any(Number), created_at: '2027-01-19T12:00:00.000Z', deleted_at: null,
    place_id: semester, section_id: biology, title: 'Lab', notes: '', due_date: '2027-02-01', due_time: '17:00',
    due_tz: 'America/New_York', completed_at: null, position: 0, reminders: null,
  })
})

test('same op twice changes nothing the second time', async () => {
  const change = op('tasks', task, { title: 'Lab 1' })
  const first = await phone.apply(change)
  const before = (await phone.pull()).rev
  expect(await phone.apply(change)).toEqual(first)
  expect((await phone.pull()).rev).toBe(before)
})

test('different fields from two devices both stay', async () => {
  const rev = await currentRev()
  await phone.apply(op('tasks', task, { title: 'Lab report' }, rev))
  await mac.apply(op('tasks', task, { due_date: '2027-02-01' }, rev))
  expect(await row('tasks', task)).toMatchObject({ title: 'Lab report', due_date: '2027-02-01' })
})

test('same field: the last to reach the server wins and the replaced value is kept', async () => {
  const rev = await currentRev()
  await phone.apply(op('tasks', task, { title: 'From phone' }, rev))
  await mac.apply(op('tasks', task, { title: 'From mac' }, rev))
  expect((await row('tasks', task)).title).toBe('From mac')
  const history = await db.as(user).query(`select field, old_value, new_value from task_history where task_id = $1 order by at, id`, [task])
  expect(history).toContainEqual({ field: 'title', old_value: 'From phone', new_value: 'From mac' })
})

test('a delete that had not seen an edit is not carried out', async () => {
  const rev = await currentRev()
  await phone.apply(op('tasks', task, { title: 'Edited' }, rev))
  expect(await mac.status(op('tasks', task, { deleted_at: now() }, rev))).toEqual(['kept'])
  expect(await row('tasks', task)).toMatchObject({ title: 'Edited', deleted_at: null })
})

test('an edit arriving after a delete brings the task back', async () => {
  const rev = await currentRev()
  await phone.apply(op('tasks', task, { deleted_at: now() }, rev))
  expect((await row('tasks', task)).deleted_at).not.toBeNull()
  expect(await mac.status(op('tasks', task, { title: 'Still working on it' }, rev))).toEqual(['ok'])
  expect(await row('tasks', task)).toMatchObject({ title: 'Still working on it', deleted_at: null })
})

test('a device can delete what it just edited', async () => {
  const rev = await currentRev()
  expect(
    await phone.status(op('tasks', task, { title: 'Oops' }, rev), op('tasks', task, { deleted_at: now() }, rev)),
  ).toEqual(['ok', 'ok'])
  expect((await row('tasks', task)).deleted_at).not.toBeNull()
})

test('a delete that has seen the other device edit goes ahead', async () => {
  await mac.apply(op('tasks', task, { title: 'Edited' }, await currentRev()))
  expect(await phone.status(op('tasks', task, { deleted_at: now() }, await currentRev()))).toEqual(['ok'])
})

test('a new task in a deleted semester brings back the semester and its class', async () => {
  const at = now()
  expect(
    await phone.status(
      op('tasks', task, { deleted_at: at }),
      op('sections', biology, { deleted_at: at }),
      op('places', semester, { deleted_at: at }),
    ),
  ).toEqual(['ok', 'ok', 'ok'])
  const late = randomUUID()
  expect(await mac.status(op('tasks', late, { place_id: semester, section_id: biology, title: 'Late' }))).toEqual(['ok'])
  expect(await row('places', semester)).toMatchObject({ deleted_at: null })
  expect(await row('sections', biology)).toMatchObject({ deleted_at: null })
  expect((await row('tasks', task)).deleted_at).not.toBeNull()
})

test('deleting a list or class that holds an unseen task keeps it', async () => {
  await mac.apply(op('tasks', randomUUID(), { place_id: semester, section_id: biology, title: 'Unseen' }))
  expect(
    await phone.status(
      op('tasks', task, { deleted_at: now() }),
      op('sections', biology, { deleted_at: now() }),
      op('places', semester, { deleted_at: now() }),
    ),
  ).toEqual(['ok', 'kept', 'kept'])
})

test('moving a deleted class in the order does not bring it back', async () => {
  await phone.apply(op('tasks', task, { deleted_at: now() }), op('sections', biology, { deleted_at: now() }))
  await mac.apply(op('sections', biology, { position: 4 }))
  expect((await row('sections', biology)).deleted_at).not.toBeNull()
})

test('a kept or refused change hands the row back on the next pull', async () => {
  const { rev } = await phone.pull()
  await phone.apply(op('sections', biology, { color: 'pink' }), op('sections', biology, { deleted_at: now() }))
  const changed = await phone.pull(rev)
  expect(changed.sections).toEqual([expect.objectContaining({ id: biology, color: 'teal', deleted_at: null })])
})

test('one bad op does not block the rest', async () => {
  const results = await phone.apply(
    op('tasks', task, { title: 'Before' }),
    op('sections', biology, { color: 'pink' }),
    op('tasks', task, { notes: 'After' }),
  )
  expect(results.map((r) => r.status)).toEqual(['ok', 'refused', 'ok'])
  expect(results[1].reason).toBeTruthy()
  expect(await row('tasks', task)).toMatchObject({ title: 'Before', notes: 'After' })
})

test('refuses fields and values the app may not set', async () => {
  const bad = [
    op('tasks', task, { owner: randomUUID() }),
    op('tasks', task, { rev: 9999 }),
    op('tasks', task, { seen: {} }),
    op('tasks', task, { nonsense: 1 }),
    op('tasks', task, { title: '   ' }),
    op('tasks', task, { title: 'x'.repeat(501) }),
    op('tasks', task, { due_time: '25:00' }),
    op('tasks', task, { due_tz: 'Mars/Base' }),
    op('tasks', task, { due_date: null, due_time: '10:00' }),
    op('tasks', task, { reminders: [{ type: 'before', minutes: -5 }] }),
    op('tasks', task, { reminders: 'soon' }),
    op('places', semester, { is_inbox: true }),
    op('places', semester, { kind: 'list' }),
    op('settings', user, { pins: [] }),
    op('settings', user, { pins: Array(6).fill({ type: 'view', view: 'today' }) }),
    op('task_history', task, { field: 'x' }),
    op('sections', randomUUID(), { place_id: randomUUID(), name: 'Nowhere', color: 'blue' }),
  ]
  expect(await phone.status(...bad)).toEqual(bad.map(() => 'refused'))
})

test("a task can't sit in another semester's class", async () => {
  const other = randomUUID()
  await phone.apply(op('places', other, { kind: 'semester', name: 'Fall' }))
  expect(await phone.status(op('tasks', task, { place_id: other }))).toEqual(['refused'])
  expect(await phone.status(op('tasks', task, { place_id: other, section_id: null }))).toEqual(['ok'])
})

test('the Inbox cannot be deleted or archived', async () => {
  const inbox = (await phone.pull()).places.find((p: { is_inbox: boolean }) => p.is_inbox).id
  expect(await phone.status(op('places', inbox, { deleted_at: now() }), op('places', inbox, { archived_at: now() }))).toEqual([
    'refused',
    'refused',
  ])
})

test('a pull returns exactly the rows changed since', async () => {
  const { rev } = await phone.pull()
  expect(await phone.pull(rev)).toEqual({ rev, places: [], sections: [], tasks: [], settings: [] })
  await phone.apply(op('tasks', task, { title: 'New name' }))
  const next = await phone.pull(rev)
  expect(next.rev).toBeGreaterThan(rev)
  expect(next.tasks.map((t: { id: string }) => t.id)).toEqual([task])
  expect(next.places).toEqual([])
})
