import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { INBOX, openApp, setWide } from '../../tests/app.tsx'
import { fakePush, IPHONE, recordingBackend } from '../../tests/push.ts'
import { addPlace, addSection, addTask } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'
import * as dates from '../domain/dates.ts'

vi.mock('../domain/dates.ts', async (original) => {
  const real = await original<typeof dates>()
  return { ...real, deviceTz: vi.fn(real.deviceTz) }
})

beforeEach(() => {
  setWide(false)
  localStorage.clear()
})
afterEach(() => {
  vi.mocked(dates.deviceTz).mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

let semester: string, bio: string, lab: string, bank: string
const seed = async (db: MemoDb) => {
  semester = await addPlace(db, { kind: 'semester', name: 'Spring' })
  bio = await addSection(db, { place_id: semester, name: 'Biology 101', color: 'teal' })
  lab = await addTask(db, { title: 'Lab', place_id: semester, section_id: bio, due_date: '2027-03-02' })
  bank = await addTask(db, { title: 'Bank', place_id: INBOX })
}
const inNewYork = (db: MemoDb) => db.settings.toCollection().modify({ home_tz: 'America/New_York' })
const group = async (name: string) => within(await screen.findByRole('group', { name }))

test('an iPhone browser tab shows the Home Screen steps', async () => {
  fakePush({ userAgent: IPHONE, missing: true })
  await openApp('/settings')
  const steps = await screen.findAllByRole('listitem', { name: /step/i })
  expect(steps.map((s) => s.textContent)).toEqual([
    expect.stringContaining('Share'),
    expect.stringContaining('Add to Home Screen'),
    expect.stringContaining('Open Memo from your Home Screen'),
  ])
  expect(screen.queryByRole('button', { name: 'Turn on reminders' })).toBeNull()
})

test('asks for permission only after a tap, then offers a test', async () => {
  const { requestPermission } = fakePush()
  const { calls, services } = recordingBackend()
  const { user } = await openApp('/settings', undefined, services)
  const turnOn = await screen.findByRole('button', { name: 'Turn on reminders' })
  expect(requestPermission).not.toHaveBeenCalled()
  await user.click(turnOn)
  await user.click(await screen.findByRole('button', { name: 'Send a test reminder' }))
  expect(await screen.findByText(/should arrive within/)).toBeVisible()
  expect(calls).toEqual(['register https://web.push.apple.com/1', 'test'])
})

test('blocked explains where to turn it back on', async () => {
  fakePush({ permission: 'denied' })
  await openApp('/settings')
  expect(await screen.findByText(/blocked/)).toHaveTextContent(/browser's settings/)
})

test('a failure to turn on says so', async () => {
  fakePush()
  const { backend, services } = recordingBackend()
  backend.registerDevice = () => Promise.reject(new TypeError('offline'))
  const { user } = await openApp('/settings', undefined, services)
  await user.click(await screen.findByRole('button', { name: 'Turn on reminders' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't turn on reminders. Check your connection and try again.")
})

test('the usual setting can be changed, and switched off', async () => {
  const { user, settings } = await openApp('/settings')
  const classes = await group('Tasks in classes')
  fireEvent.change(classes.getByLabelText('Time the evening before'), { target: { value: '20:30' } })
  await waitFor(async () => expect((await settings()).reminder_defaults.semester[0]).toEqual({ type: 'evening_before', at: '20:30' }))
  await user.selectOptions(classes.getByLabelText('How long before'), '30')
  await waitFor(async () => expect((await settings()).reminder_defaults.semester).toEqual([
    { type: 'evening_before', at: '20:30' }, { type: 'before', minutes: 30 },
  ]))
  await user.click(classes.getByLabelText('The evening before'))
  await user.click(await classes.findByLabelText("Before it's due, if it has a time"))
  await waitFor(async () => expect((await settings()).reminder_defaults).toEqual({ semester: [], other: [] }))
})

test('a task uses its class setting until it has its own', async () => {
  const { user, db } = await openApp('/settings', async (db) => {
    await seed(db)
    await db.sections.update(bio, { reminders: [{ type: 'evening_before', at: '18:00' }] })
  })
  history.pushState(null, '', `/task/${lab}`)
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
  const picker = await group('Reminders')
  expect(picker.getByText("Uses Biology 101's setting: 6:00 PM the evening before")).toBeVisible()
  await user.click(picker.getByRole('button', { name: 'Change' }))
  await user.click(await picker.findByLabelText('The evening before'))
  await waitFor(async () => expect((await db.tasks.get(lab))?.reminders).toEqual([]))
  expect(await picker.findByText('No reminders.')).toBeVisible()
  await user.click(picker.getByRole('button', { name: 'Use the default' }))
  await waitFor(async () => expect((await db.tasks.get(lab))?.reminders).toBeNull())
})

test('a task can have a reminder at a set date and time', async () => {
  const { user, db } = await openApp('/', seed)
  history.pushState(null, '', `/task/${bank}`)
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
  const picker = await group('Reminders')
  expect(picker.getByText('Uses your usual setting: None')).toBeVisible()
  await user.click(picker.getByRole('button', { name: 'Change' }))
  await user.click(await picker.findByLabelText('At a date and time'))
  fireEvent.change(await picker.findByLabelText('Reminder date and time'), { target: { value: '2027-03-01T09:15' } })
  await waitFor(async () => expect((await db.tasks.get(bank))?.reminders).toEqual([{ type: 'at', at: '2027-03-01T09:15' }]))
})

test('a semester and its classes have their own settings', async () => {
  const { user, db } = await openApp('/', seed)
  history.pushState(null, '', `/p/${semester}/edit`)
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
  const whole = await group('Reminders for this semester')
  expect(whole.getByText('Uses your usual setting: 6:00 PM the evening before, and 1 hour before')).toBeVisible()
  await user.click(whole.getByRole('button', { name: 'Change' }))
  await user.click(whole.getByLabelText("Before it's due, if it has a time"))
  await user.click(screen.getByText('Reminders for each class'))
  const forBio = await group('Reminders for Biology 101')
  expect(forBio.getByText("Uses this semester's setting: 6:00 PM the evening before")).toBeVisible()
  await user.click(forBio.getByRole('button', { name: 'Change' }))
  await user.click(forBio.getByLabelText('The evening before'))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(async () => {
    expect((await db.places.get(semester))?.reminders).toEqual([{ type: 'evening_before', at: '18:00' }])
    expect((await db.sections.get(bio))?.reminders).toEqual([])
  })
})

test('a list has its own setting', async () => {
  const { user, db } = await openApp(`/p/${INBOX}/edit`)
  const picker = await group('Reminders')
  await user.click(picker.getByRole('button', { name: 'Change' }))
  await user.click(picker.getByLabelText("Before it's due, if it has a time"))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(async () => expect((await db.places.get(INBOX))?.reminders).toEqual([{ type: 'before', minutes: 60 }]))
})

test('a task says when this device gets no reminders', async () => {
  fakePush()
  const { user } = await openApp('/', seed)
  history.pushState(null, '', `/task/${lab}`)
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
  await user.click(await screen.findByRole('link', { name: 'Reminders are off on this device. Turn on' }))
  expect(await screen.findByRole('button', { name: 'Turn on reminders' })).toBeVisible()
})

test('offers once to move reminder times to a new time zone', async () => {
  vi.mocked(dates.deviceTz).mockReturnValue('America/Los_Angeles')
  const { user, view } = await openApp('/settings', inNewYork)
  const ask = await screen.findByRole('region', { name: 'Time zone' })
  expect(ask).toHaveTextContent('Move reminder times to Pacific time?')
  await user.click(within(ask).getByRole('button', { name: 'Not now' }))
  expect(screen.queryByRole('region', { name: 'Time zone' })).toBeNull()
  view.unmount()

  const again = await openApp('/settings', inNewYork)
  await screen.findByText('Reminder times follow Eastern time.')
  expect(screen.queryByRole('region', { name: 'Time zone' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Change to Pacific time' }))
  await waitFor(async () => expect((await again.settings()).home_tz).toBe('America/Los_Angeles'))
})

test('does not ask between two names for the same time', async () => {
  vi.mocked(dates.deviceTz).mockReturnValue('America/Detroit')
  await openApp('/settings', inNewYork)
  await screen.findByText('Reminder times follow Eastern time.')
  expect(screen.queryByRole('region', { name: 'Time zone' })).toBeNull()
})

test('a tapped reminder opens its task in the window that is already open', async () => {
  const { container } = fakePush({ permission: 'granted' })
  await openApp('/settings', seed)
  await screen.findByRole('heading', { name: 'Settings' })
  act(() => void container.dispatchEvent(new MessageEvent('message', { data: { open: `/task/${lab}` } })))
  expect(await screen.findByDisplayValue('Lab')).toBeVisible()
})

test('signing out stops this device getting reminders', async () => {
  const { current } = fakePush({ permission: 'granted' })
  const { calls, services } = recordingBackend()
  const { user } = await openApp('/settings', undefined, services)
  await waitFor(() => expect(calls).toHaveLength(1))
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(calls).toContain('remove https://web.push.apple.com/1'))
  expect(current.sub).toBeNull()
})
