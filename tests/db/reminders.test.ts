import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { device, op, type Patch } from './device.ts'
import { createTestDb, type TestDb } from './pg.ts'

let db: TestDb
let user: string
let phone: ReturnType<typeof device>
let semester: string
let bio: string
let list: string
let now: string

const setNow = async (iso: string) => {
  now = new Date(iso).toISOString()
  await db.setNow(now)
}
const change = (table: string, id: string, patch: Patch, at = now) => op(table, id, patch, 0, at)
const send = async (...ops: ReturnType<typeof op>[]) => {
  const results = await phone.apply(...ops)
  expect(results.filter((r) => r.status === 'refused')).toEqual([])
}
const times = async (task: string, status = 'pending') =>
  (await db.query<{ t: string }>('select fire_at as t from reminders where task_id = $1 and status = $2 order by 1', [task, status])).map((r) => r.t)
const due = (due_date: string, due_time: string | null = null) => ({
  due_date,
  due_time,
  due_tz: due_time ? 'America/New_York' : null,
})
async function classTask(patch: Patch, at = now) {
  const id = randomUUID()
  await send(change('tasks', id, { place_id: semester, section_id: bio, title: 'Lab', ...patch }, at))
  return id
}

beforeAll(async () => {
  db = await createTestDb()
})
beforeEach(async () => {
  await setNow('2027-03-01T15:00:00Z')
  user = await db.addUser()
  phone = device(db, user)
  semester = randomUUID()
  bio = randomUUID()
  list = randomUUID()
  await send(
    change('settings', user, { home_tz: 'America/New_York' }),
    change('places', semester, { kind: 'semester', name: 'Spring' }),
    change('sections', bio, { place_id: semester, name: 'Biology 101', color: 'teal' }),
    change('places', list, { kind: 'list', name: 'Errands' }),
  )
})

test('a class task is reminded at 6 PM the evening before, across a clock change', async () => {
  expect(await times(await classTask(due('2027-03-15')))).toEqual(['2027-03-14T22:00:00.000Z'])
})

test('a timed class task also gets one an hour before', async () => {
  expect(await times(await classTask(due('2027-03-13', '17:00')))).toEqual(['2027-03-12T23:00:00.000Z', '2027-03-13T21:00:00.000Z'])
})

test('a task in a plain list gets none', async () => {
  expect(await times(await classTask({ ...due('2027-03-13', '17:00'), place_id: list, section_id: null }))).toEqual([])
})

test('the closest setting wins', async () => {
  const mine = await classTask({ ...due('2027-03-13', '17:00'), reminders: [{ type: 'before', minutes: 30 }] })
  const inherits = await classTask(due('2027-03-13', '17:00'))
  await send(change('sections', bio, { reminders: [] }))
  expect(await times(mine)).toEqual(['2027-03-13T21:30:00.000Z'])
  expect(await times(inherits)).toEqual([])
  await send(change('sections', bio, { reminders: null }), change('places', semester, { reminders: [{ type: 'before', minutes: 0 }] }))
  expect(await times(inherits)).toEqual(['2027-03-13T22:00:00.000Z'])
})

test('changing the app default updates tasks that use it and leaves the rest', async () => {
  const mine = await classTask({ ...due('2027-03-10'), reminders: [{ type: 'evening_before', at: '20:00' }] })
  const inherits = await classTask(due('2027-03-10'))
  await send(change('settings', user, { reminder_defaults: { semester: [{ type: 'evening_before', at: '21:30' }], other: [] } }))
  expect(await times(inherits)).toEqual(['2027-03-10T02:30:00.000Z'])
  expect(await times(mine)).toEqual(['2027-03-10T01:00:00.000Z'])
})

test('moving home changes evening times, and timed tasks keep their own zone', async () => {
  const id = await classTask(due('2027-03-10', '17:00'))
  await send(change('settings', user, { home_tz: 'America/Los_Angeles' }))
  expect(await times(id)).toEqual(['2027-03-10T02:00:00.000Z', '2027-03-10T21:00:00.000Z'])
})

test('a reminder can be set for an exact time, even with no due date', async () => {
  const id = await classTask({ reminders: [{ type: 'at', at: '2027-03-05T08:00' }] })
  expect(await times(id)).toEqual(['2027-03-05T13:00:00.000Z'])
})

test.each([
  ['finishing', 'tasks', { completed_at: '2027-03-01T15:00:00Z' }, { completed_at: null }],
  ['deleting', 'tasks', { deleted_at: '2027-03-01T15:00:00Z' }, { deleted_at: null }],
  ['archiving the semester of', 'places', { archived_at: '2027-03-01T15:00:00Z' }, { archived_at: null }],
])('%s a task cancels its reminders, and undoing brings them back', async (_name, table, patch, undo) => {
  const id = await classTask(due('2027-03-10'))
  const row = table === 'tasks' ? id : semester
  await send(change(table, row, patch))
  expect(await times(id)).toEqual([])
  await send(change(table, row, undo))
  expect(await times(id)).toHaveLength(1)
})

test('a time that had already passed when the task was added is not sent', async () => {
  await setNow('2027-03-02T01:00:00Z') // 8 PM in New York
  expect(await times(await classTask(due('2027-03-02')))).toEqual([])
})

test('a task added offline before its reminder time, and synced after, is reminded at once', async () => {
  await setNow('2027-03-01T23:10:00Z') // 6:10 PM
  const id = await classTask(due('2027-03-02'), '2027-03-01T22:50:00Z')
  expect(await times(id)).toEqual(['2027-03-01T23:00:00.000Z'])
  await setNow('2027-03-03T15:00:00Z') // already past due
  expect(await times(await classTask(due('2027-03-02'), '2027-03-01T22:50:00Z'))).toEqual([])
})

test('a device clock far in the past or future does no harm', async () => {
  expect(await times(await classTask(due('2027-02-10'), '1999-01-01T00:00:00Z'))).toEqual([])
  expect(await times(await classTask(due('2027-03-10'), '2099-01-01T00:00:00Z'))).toHaveLength(1)
})

test('editing an old task sends nothing', async () => {
  const id = await classTask(due('2027-03-05'))
  await setNow('2027-03-20T15:00:00Z')
  await db.query(`update reminders set status = 'sent' where task_id = $1`, [id])
  await send(change('tasks', id, { title: 'Lab, renamed' }))
  expect(await times(id)).toEqual([])
  expect(await times(id, 'sent')).toHaveLength(1)
})

test('an edit does not send again what was already sent', async () => {
  const id = await classTask(due('2027-03-05'))
  await db.query(`update reminders set status = 'sent' where task_id = $1`, [id])
  await send(change('tasks', id, { title: 'Lab, renamed' }))
  expect(await times(id)).toEqual([])
})

test('a reminder that is due and not yet sent survives an edit', async () => {
  const id = await classTask(due('2027-03-05'))
  await setNow('2027-03-04T23:00:30Z')
  await send(change('tasks', id, { title: 'Lab, renamed' }))
  expect(await times(id)).toHaveLength(1)
})

const ENDPOINT = 'https://web.push.apple.com/abc'
test('a device belongs to whoever signed in on it last', async () => {
  const other = await db.addUser()
  const register = (who: string, endpoint = ENDPOINT) => db.as(who).query('select register_device($1, $2, $3, $4)', [endpoint, 'key', 'auth', 'Safari'])
  await register(user)
  await register(user)
  expect(await db.query('select owner from devices where endpoint = $1', [ENDPOINT])).toEqual([{ owner: user }])
  await register(other)
  expect(await db.query('select owner from devices where endpoint = $1', [ENDPOINT])).toEqual([{ owner: other }])
  await db.as(user).query('select remove_device($1)', [ENDPOINT])
  expect(await db.query('select 1 from devices where endpoint = $1', [ENDPOINT])).toHaveLength(1)
  await db.as(other).query('select remove_device($1)', [ENDPOINT])
  expect(await db.query('select 1 from devices where endpoint = $1', [ENDPOINT])).toHaveLength(0)
  for (const bad of ['http://web.push.apple.com/x', 'https://evil.test/x', 'https://web.push.apple.com.evil.test/x', 'https://evil.test/?web.push.apple.com/']) {
    await expect(register(user, bad), bad).rejects.toThrow()
  }
})
