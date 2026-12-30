import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { device, op } from './device.ts'
import { createTestDb, type TestDb } from './pg.ts'

let db: TestDb
let user: string
let phone: ReturnType<typeof device>
let devices: string[]

interface Claim { reminder_id: string; title: string; body: string; url: string; devices: { id: string; endpoint: string }[] }
const server = () => db.asRole('service_role')
const claim = async () => (await server().query<{ r: Claim[] }>('select claim_reminders(100) as r'))[0].r
const record = (c: Claim, deviceId: string, result: string) =>
  server().query('select record_delivery($1, $2, $3)', [c.reminder_id, deviceId, result])
const status = async () => (await db.query<{ status: string }>('select status from reminders where owner = $1', [user])).map((r) => r.status)
async function addDevice() {
  const [row] = await db.as(user).query<{ id: string }>('select register_device($1, $2, $3, $4) as id', [
    `https://web.push.apple.com/${randomUUID()}`, 'key', 'auth', 'Safari',
  ])
  return row.id
}

beforeAll(async () => {
  db = await createTestDb()
})
beforeEach(async () => {
  await db.query('delete from reminders')
  await db.setNow('2027-03-01T15:00:00Z')
  user = await db.addUser()
  phone = device(db, user)
  devices = [await addDevice(), await addDevice()]
  const semester = randomUUID()
  const bio = randomUUID()
  const at = '2027-03-01T15:00:00Z'
  await phone.apply(
    op('settings', user, { home_tz: 'America/New_York' }, 0, at),
    op('places', semester, { kind: 'semester', name: 'Spring' }, 0, at),
    op('sections', bio, { place_id: semester, name: 'Biology 101', color: 'teal' }, 0, at),
    op('tasks', randomUUID(), { place_id: semester, section_id: bio, title: 'Lab', due_date: '2027-03-02' }, 0, at),
  )
})
const evening = () => db.setNow('2027-03-01T23:00:20Z')

test('nothing goes out early', async () => {
  expect(await claim()).toEqual([])
})

test('a due reminder is claimed once, with what to say and who to tell', async () => {
  await evening()
  const [first, ...rest] = await claim()
  expect(rest).toEqual([])
  expect(first).toMatchObject({ title: 'Lab', body: 'Biology 101', due_date: '2027-03-02', due_time: null })
  expect(first.url).toMatch(/^\/task\/[0-9a-f-]{36}$/)
  expect(first.devices.map((d) => d.id).sort()).toEqual([...devices].sort())
  expect(await claim()).toEqual([])
})

test('sends the time of a timed task', async () => {
  const list = randomUUID()
  await phone.apply(
    op('places', list, { kind: 'list', name: 'Errands' }, 0, '2027-03-01T15:00:00Z'),
    op('tasks', randomUUID(), {
      place_id: list, title: 'Bank', due_date: '2027-03-01', due_time: '17:05', due_tz: 'America/New_York', reminders: [{ type: 'before', minutes: 30 }],
    }, 0, '2027-03-01T15:00:00Z'),
  )
  await db.setNow('2027-03-01T21:35:10Z')
  expect((await claim())[0]).toMatchObject({ title: 'Bank', body: 'Errands', due_date: '2027-03-01', due_time: '17:05' })
})

test('one that was never recorded is tried again after two minutes', async () => {
  await evening()
  const [first] = await claim()
  await db.setNow('2027-03-01T23:01:50Z')
  expect(await claim()).toEqual([])
  await db.setNow('2027-03-01T23:02:30Z')
  expect((await claim())[0].reminder_id).toBe(first.reminder_id)
})

test('only the device that failed is tried again', async () => {
  await evening()
  const [first] = await claim()
  await record(first, devices[0], 'sent')
  await record(first, devices[1], 'failed')
  expect(await status()).toEqual(['pending'])
  await db.setNow('2027-03-01T23:03:00Z')
  const [again] = await claim()
  expect(again.devices.map((d) => d.id)).toEqual([devices[1]])
  await record(again, devices[1], 'sent')
  expect(await status()).toEqual(['sent'])
  await db.setNow('2027-03-02T10:00:00Z')
  expect(await claim()).toEqual([])
})

test('a device that is gone is forgotten', async () => {
  await evening()
  const [first] = await claim()
  await record(first, devices[0], 'gone')
  await record(first, devices[1], 'sent')
  expect(await db.query('select id from devices where owner = $1', [user])).toEqual([{ id: devices[1] }])
  expect(await status()).toEqual(['sent'])
})

test('gives up after a day', async () => {
  await evening()
  await claim()
  await db.setNow('2027-03-02T23:30:00Z')
  expect(await claim()).toEqual([])
  expect(await status()).toEqual(['failed'])
})

test('with no devices there is nothing to do', async () => {
  await db.query('delete from devices where owner = $1', [user])
  await evening()
  expect(await claim()).toEqual([])
  expect(await status()).toEqual(['skipped'])
})

test('a test reminder goes out on the next run', async () => {
  await db.as(user).query('select test_reminder()')
  expect((await claim())[0]).toMatchObject({ title: 'Reminders are working', due_date: null, url: '/settings' })
})

test('people cannot claim or record reminders', async () => {
  await expect(db.as(user).query('select claim_reminders(1)')).rejects.toThrow(/permission denied/)
  await expect(db.as(user).query('select record_delivery($1, $1, $2)', [randomUUID(), 'gone'])).rejects.toThrow(/permission denied/)
})
