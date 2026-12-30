import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { INBOX, openApp, setWide } from '../../tests/app.tsx'
import { addPlace, addSection, addTask, archivePlace, editSettings } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'
import type { Pin } from '../domain/types.ts'
import { addDays, deviceTz, todayIn } from '../domain/dates.ts'
import { archiveCandidate } from './archive.ts'

beforeEach(() => {
  localStorage.clear()
  setWide(false)
})
afterEach(() => vi.unstubAllGlobals())

const pin = (id: string): Pin => ({ type: 'place', id })
const today = todayIn(new Date(), deviceTz())
const classes = async (db: MemoDb) =>
  (await db.sections.toArray()).filter((s) => !s.deleted_at).sort((a, b) => a.position - b.position)

async function fillSemester(user: UserEvent, start = '2027-01-20', end = '2027-05-07') {
  await user.type(await screen.findByLabelText('Name'), 'Spring 2027')
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: start } })
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: end } })
}

test('making a semester saves its classes, pins it, and opens there', async () => {
  const { user, db, settings } = await openApp('/new/semester')
  await fillSemester(user)
  await user.type(screen.getByLabelText('Class 1'), 'Biology 101')
  await user.click(screen.getByRole('button', { name: 'Add a class' }))
  await user.type(screen.getByLabelText('Class 2'), 'World History')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })).toBeInTheDocument()
  const place = (await db.places.toArray()).find((p) => p.name === 'Spring 2027')!
  expect(place).toMatchObject({ kind: 'semester', start_date: '2027-01-20', end_date: '2027-05-07' })
  expect((await classes(db)).map((s) => [s.name, s.color])).toEqual([['Biology 101', 'blue'], ['World History', 'teal']])
  expect(await settings()).toMatchObject({ pins: [pin(INBOX), pin(place.id)], opening: pin(place.id) })
})

test('pinning can be turned off', async () => {
  const { user, settings } = await openApp('/new/semester')
  await fillSemester(user)
  await user.type(screen.getByLabelText('Class 1'), 'Biology 101')
  await user.click(screen.getByRole('checkbox', { name: 'Pin it and open Memo here' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })
  expect((await settings()).pins).toEqual([pin(INBOX)])
})

test('explains what is missing', async () => {
  const { user, db } = await openApp('/new/semester')
  await fillSemester(user, '2027-05-07', '2027-01-20')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Add at least one class.')
  await user.type(screen.getByLabelText('Class 1'), 'Biology 101')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('alert')).toHaveTextContent('The end date is before the start date.')
  expect(await db.places.count()).toBe(1)
})

test('with five pins, asks which one gives way', async () => {
  const { user, settings } = await openApp('/new/semester', async (db) => {
    const pins = [pin(INBOX)]
    for (const name of ['a', 'b', 'c', 'd']) pins.push(pin(await addPlace(db, { kind: 'list', name })))
    await editSettings(db, { pins })
  })
  await fillSemester(user)
  await user.type(screen.getByLabelText('Class 1'), 'Biology 101')
  await user.selectOptions(screen.getByLabelText('Pin it in place of'), 'c')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })
  const bar = screen.getByRole('navigation', { name: 'Pinned' })
  await waitFor(() =>
    expect(within(bar).getAllByRole('link').map((l) => l.textContent)).toEqual(['Inbox', 'a', 'b', 'Spring 2027', 'd']),
  )
  expect((await settings()).pins).toHaveLength(5)
})

let spring: string
async function seedSpring(db: MemoDb, end = '2099-05-07') {
  spring = await addPlace(db, { kind: 'semester', name: 'Spring 2027', start_date: '2020-01-20', end_date: end })
  const bio = await addSection(db, { place_id: spring, name: 'Biology 101', color: 'blue' })
  await addSection(db, { place_id: spring, name: 'World History', color: 'teal' })
  await addTask(db, { title: 'Lab', place_id: spring, section_id: bio })
  await addTask(db, { title: 'Quiz', place_id: spring, section_id: bio })
  await editSettings(db, { pins: [pin(spring), pin(INBOX)], opening: pin(spring) })
}

test('classes can be renamed, recolored, and reordered', async () => {
  const { user, db } = await openApp('/', seedSpring)
  await user.click(await screen.findByRole('link', { name: 'Edit Spring 2027' }))
  const first = await screen.findByLabelText('Class 1')
  await user.clear(first)
  await user.type(first, 'Biology 102')
  await user.selectOptions(screen.getByLabelText('Color of Biology 102'), 'purple')
  await user.click(screen.getByRole('button', { name: 'Move Biology 102 down' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })
  await waitFor(async () =>
    expect((await classes(db)).map((s) => [s.name, s.color])).toEqual([['World History', 'teal'], ['Biology 102', 'purple']]),
  )
})

test('deleting a class says how many tasks go with it, and can be undone', async () => {
  const { user, db } = await openApp('/', seedSpring)
  await user.click(await screen.findByRole('link', { name: 'Edit Spring 2027' }))
  await user.click(await screen.findByRole('button', { name: 'Delete Biology 101' }))
  expect(await screen.findByText('Deleted Biology 101 and 2 tasks')).toBeInTheDocument()
  expect(await classes(db)).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(async () => expect((await db.tasks.toArray()).filter((t) => !t.deleted_at)).toHaveLength(2))
  await waitFor(() => expect(screen.getByLabelText('Class 1')).toHaveValue('Biology 101'))
})

test('a semester can be deleted with undo, and archived and restored', async () => {
  const { user, db } = await openApp('/', seedSpring)
  await user.click(await screen.findByRole('link', { name: 'Edit Spring 2027' }))
  await user.click(await screen.findByRole('button', { name: 'Delete semester' }))
  expect(await screen.findByText('Deleted Spring 2027 and 2 tasks')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(async () => expect((await db.places.get(spring))!.deleted_at).toBeNull())
  await user.click(await screen.findByRole('link', { name: 'Spring 2027' }))
  await user.click(await screen.findByRole('link', { name: 'Edit Spring 2027' }))
  await user.click(await screen.findByRole('button', { name: 'Archive' }))
  await waitFor(async () => expect((await db.places.get(spring))!.archived_at).toBeTruthy())
  await screen.findByRole('heading', { level: 1, name: 'Inbox' })
  await user.click(await screen.findByRole('link', { name: 'All lists' }))
  await user.click(await screen.findByRole('button', { name: 'Archived 1' }))
  await user.click(screen.getByRole('link', { name: 'Spring 2027' }))
  await user.click(await screen.findByRole('button', { name: 'Restore' }))
  await waitFor(async () => expect((await db.places.get(spring))!.archived_at).toBeNull())
})

test('lists can be made and renamed, and the Inbox can only be renamed', async () => {
  const { user, db } = await openApp('/new/list')
  await user.type(await screen.findByLabelText('Name'), 'Errands')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await user.click(await screen.findByRole('link', { name: 'Edit Errands' }))
  await user.clear(await screen.findByLabelText('Name'))
  await user.type(screen.getByLabelText('Name'), 'Chores')
  expect(screen.getByRole('button', { name: 'Delete list' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await screen.findByRole('heading', { level: 1, name: 'Chores' })
  expect((await db.places.toArray()).map((p) => p.name).sort()).toEqual(['Chores', 'Inbox'])
  await user.click(screen.getByRole('link', { name: 'Inbox' }))
  await user.click(await screen.findByRole('link', { name: 'Edit Inbox' }))
  expect(await screen.findByLabelText('Name')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Delete|Archive/ })).toBeNull()
})

test('picks the ended semester to offer', async () => {
  const { db } = await openApp('/all', (d) => seedSpring(d, '2027-05-07'))
  const places = await db.places.toArray()
  const now = new Date('2027-05-08T12:00:00Z').getTime()
  expect(archiveCandidate(places, '2027-05-07', {}, now)).toBeNull()
  expect(archiveCandidate(places, '2027-05-08', {}, now)?.id).toBe(spring)
  expect(archiveCandidate(places, '2027-05-08', { [spring]: now + 1 }, now)).toBeNull()
  expect(archiveCandidate(places, '2027-05-08', { [spring]: now - 1 }, now)?.id).toBe(spring)
})

test('after a semester ends, offers to archive it and move its pin', async () => {
  let summer = ''
  const { user, db, settings } = await openApp('/', async (d) => {
    await seedSpring(d, addDays(today, -2))
    summer = await addPlace(d, { kind: 'semester', name: 'Summer 2027', start_date: today, end_date: '2099-01-01' })
  })
  expect(await screen.findByText('Spring 2027 has ended. Archive it?')).toBeInTheDocument()
  expect((await db.places.get(spring))!.archived_at).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Archive' }))
  expect(await screen.findByText('Open Memo to Summer 2027 now?')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Move the pin' }))
  await waitFor(async () => expect(await settings()).toMatchObject({ pins: [pin(summer), pin(INBOX)], opening: pin(summer) }))
})

test('"Not now" holds for a while', async () => {
  const { user, view, db } = await openApp('/', (d) => seedSpring(d, addDays(today, -2)))
  await user.click(await screen.findByRole('button', { name: 'Not now' }))
  expect(screen.queryByText(/has ended/)).toBeNull()
  expect((await db.places.get(spring))!.archived_at).toBeNull()
  view.unmount()
  const again = await openApp('/', (d) => seedSpring(d, addDays(today, -2)))
  expect(await screen.findByText(/has ended/)).toBeInTheDocument() // a different semester
  again.view.unmount()
})

test('an archived semester is never offered again', async () => {
  await openApp('/all', async (d) => {
    await seedSpring(d, addDays(today, -2))
    await archivePlace(d, spring)
  })
  await screen.findByRole('heading', { name: 'All lists' })
  expect(screen.queryByText(/has ended/)).toBeNull()
})
