import userEvent from '@testing-library/user-event'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { INBOX, openApp, setWide } from '../../tests/app.tsx'
import { addPlace, addSection, addTask, deleteTask, editSettings } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'
import { findLinks } from './links.ts'

beforeEach(() => {
  localStorage.clear()
  setWide(false)
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 0, 20, 10, 0)) // a Wednesday
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

let spring: string
let bio: string
let art: string
async function seed(db: MemoDb) {
  spring = await addPlace(db, { kind: 'semester', name: 'Spring 2027', start_date: '2027-01-20', end_date: '2027-05-07' })
  bio = await addSection(db, { place_id: spring, name: 'Biology 101', color: 'blue' })
  art = await addSection(db, { place_id: spring, name: 'Studio Art', color: 'teal' })
  await editSettings(db, { opening: { type: 'place', id: spring } })
}
const open = async (db: MemoDb) => (await db.tasks.toArray()).filter((t) => !t.deleted_at)
const addButton = async () => {
  if (location.pathname !== '/settings') await screen.findByRole('region', { name: 'Biology 101' })
  return screen.getByRole('button', { name: 'Add a task' })
}

test('adds a task to the class on screen, reading its date', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await addButton())
  await user.type(screen.getByLabelText('New task'), 'Quiz 2 Fri 5pm')
  expect(screen.getByRole('button', { name: "Fri, Jan 22, 5:00 PM. Don't use this date" })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(async () => expect(await open(db)).toHaveLength(1))
  expect((await open(db))[0]).toMatchObject({
    title: 'Quiz 2', due_date: '2027-01-22', due_time: '17:00', place_id: spring, section_id: bio,
  })
  expect(screen.getByLabelText('New task')).toHaveValue('')
  expect(screen.getByLabelText('New task')).toHaveFocus()
})

test('a date can be refused, leaving the title whole', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await addButton())
  await user.type(screen.getByLabelText('New task'), 'Quiz 1/28')
  await user.click(screen.getByRole('button', { name: "Thu, Jan 28. Don't use this date" }))
  await user.type(screen.getByLabelText('New task'), ' practice{Enter}')
  await waitFor(async () => expect(await open(db)).toHaveLength(1))
  expect((await open(db))[0]).toMatchObject({ title: 'Quiz 1/28 practice', due_date: null })
})

test('the class on screen changes where a task goes, and it can be changed before saving', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await screen.findByRole('button', { name: 'Studio Art' }))
  await user.click(await addButton())
  expect(await screen.findByLabelText('Goes in')).toHaveDisplayValue('Studio Art')
  await user.type(screen.getByLabelText('New task'), 'Sketch{Enter}')
  await waitFor(async () => expect((await open(db))[0]).toMatchObject({ place_id: spring, section_id: art }))
  await user.selectOptions(screen.getByLabelText('Goes in'), 'Inbox')
  await user.type(screen.getByLabelText('New task'), 'Buy paper{Enter}')
  await waitFor(async () => expect(await open(db)).toHaveLength(2))
  expect((await open(db)).find((t) => t.title === 'Buy paper')).toMatchObject({ place_id: INBOX, section_id: null })
})

test('away from a list, tasks go to the Inbox', async () => {
  const { user, db } = await openApp('/settings', seed)
  await screen.findByRole('heading', { name: 'Settings' })
  await user.click(await addButton())
  await user.type(screen.getByLabelText('New task'), 'Buy paper{Enter}')
  await waitFor(async () => expect((await open(db))[0]).toMatchObject({ place_id: INBOX }))
})

test('pasting several lines can make several tasks', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await addButton())
  await user.click(screen.getByLabelText('New task'))
  await user.paste('- Read ch 1\n- Quiz 1 Friday\n- Essay due Jan 30')
  await user.click(await screen.findByRole('button', { name: 'Make 3 tasks' }))
  await waitFor(async () => expect(await open(db)).toHaveLength(3))
  const rows = (await open(db)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  expect(rows.map((t) => [t.title, t.due_date, t.section_id])).toEqual([
    ['Read ch 1', null, bio],
    ['Quiz 1', '2027-01-22', bio],
    ['Essay', '2027-01-30', bio],
  ])
})

test('pasted lines show their dates, and each can be refused', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await addButton())
  await user.click(screen.getByLabelText('New task'))
  await user.paste('Quiz 1 Friday\nRead about May 4')
  const second = within((await screen.findAllByRole('listitem')).find((li) => li.textContent!.includes('Read'))!)
  await user.click(second.getByRole('button', { name: /Don't use this date/ }))
  expect(second.getByText('Read about May 4')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Make 2 tasks' }))
  await waitFor(async () => expect(await open(db)).toHaveLength(2))
  const rows = (await open(db)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  expect(rows.map((t) => [t.title, t.due_date])).toEqual([['Quiz 1', '2027-01-22'], ['Read about May 4', null]])
})

test('or stay as one, with the rest in the notes', async () => {
  const { user, db } = await openApp('/', seed)
  await user.click(await addButton())
  await user.click(screen.getByLabelText('New task'))
  await user.paste('Read ch 1\nand ch 2\n\n- then the summary')
  await user.click(await screen.findByRole('button', { name: 'Keep as one' }))
  expect(screen.getByLabelText('New task')).toHaveValue('Read ch 1')
  expect(screen.getByText('The other lines go in its notes.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(async () => expect(await open(db)).toMatchObject([{ title: 'Read ch 1', notes: 'and ch 2\n\n- then the summary' }]))
  expect(screen.queryByText('The other lines go in its notes.')).toBeNull()
})

let lab: string
async function seedLab(db: MemoDb) {
  await seed(db)
  lab = await addTask(db, {
    title: 'Lab', place_id: spring, section_id: bio, due_date: '2027-01-22', due_time: '17:00', notes: 'See https://example.com/lab.',
  })
}
const sheet = () => screen.findByRole('dialog', { name: 'Task' })

test('opens a task from the board and saves edits by itself', async () => {
  const { user, db } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  const title = within(await sheet()).getByLabelText('Title')
  await user.clear(title)
  await user.type(title, 'Lab report')
  await waitFor(async () => expect((await db.tasks.get(lab))!.title).toBe('Lab report'), { timeout: 2000 })
  await user.type(screen.getByLabelText('Notes'), ' Bring goggles')
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(async () => expect((await db.tasks.get(lab))!.notes).toBe('See https://example.com/lab. Bring goggles'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByRole('region', { name: 'Biology 101' })).toBeInTheDocument()
})

test('an emptied title goes back to what it was', async () => {
  const { user, db } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  const title = within(await sheet()).getByLabelText('Title')
  await user.clear(title)
  await user.tab()
  expect(title).toHaveValue('Lab')
  expect((await db.tasks.get(lab))!.title).toBe('Lab')
})

test('changes when and where a task is', async () => {
  const { user, db } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  await sheet()
  fireEvent.change(screen.getByLabelText('Due'), { target: { value: '2027-02-01' } })
  await waitFor(async () => expect(await db.tasks.get(lab)).toMatchObject({ due_date: '2027-02-01', due_time: '17:00' }))
  await user.click(screen.getByRole('button', { name: 'Remove time' }))
  await waitFor(async () => expect(await db.tasks.get(lab)).toMatchObject({ due_date: '2027-02-01', due_time: null }))
  await user.click(screen.getByRole('button', { name: 'Remove date' }))
  await waitFor(async () => expect((await db.tasks.get(lab))!.due_date).toBeNull())
  await waitFor(() => expect(screen.queryByLabelText('Time')).toBeNull())
  await user.selectOptions(screen.getByLabelText('In'), 'Studio Art')
  await waitFor(async () => expect((await db.tasks.get(lab))!.section_id).toBe(art))
})

test('half-typing a new date does not throw the old one away', async () => {
  const { user, db } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  await sheet()
  fireEvent.change(screen.getByLabelText('Due'), { target: { value: '' } })
  await new Promise((r) => setTimeout(r, 50))
  expect(await db.tasks.get(lab)).toMatchObject({ due_date: '2027-01-22', due_time: '17:00' })
})

test('deleting closes the sheet and offers undo', async () => {
  const { user, db } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  await user.click(within(await sheet()).getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await open(db)).toHaveLength(0)
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  await waitFor(async () => expect(await open(db)).toHaveLength(1))
})

test('a deleted task says so', async () => {
  const { db } = await openApp('/', seedLab)
  await waitFor(() => screen.getByText('Lab'))
  await deleteTask(db, lab)
  await act(() => void window.history.pushState(null, '', `/task/${lab}`))
  act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
  const user = userEvent.setup()
  expect(await screen.findByText('This task was deleted.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('finds only web links in notes', () => {
  expect(findLinks('See https://example.com/lab. Or (http://a.test/x?y=1), javascript:alert(1) ftp://no.test')).toEqual([
    'https://example.com/lab',
    'http://a.test/x?y=1',
  ])
})

test('links open safely in a new tab', async () => {
  const { user } = await openApp('/', seedLab)
  await user.click(await screen.findByRole('link', { name: /Lab/ }))
  const link = within(await sheet()).getByRole('link', { name: 'https://example.com/lab' })
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

test('a task this device has not heard of yet is not called deleted', async () => {
  await openApp('/task/99999999-0000-4000-8000-000000000000', seed)
  expect(await screen.findByText(/This task isn't on this device/)).toBeInTheDocument()
  expect(screen.queryByText('This task was deleted.')).toBeNull()
})
