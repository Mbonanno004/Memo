import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { INBOX, openApp, setWide } from '../../tests/app.tsx'
import { addPlace, addSection, addTask, editSettings, setDone } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'
import { addDays, deviceTz, todayIn } from '../domain/dates.ts'

beforeEach(() => {
  localStorage.clear()
  setWide(false)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const today = todayIn(new Date(), deviceTz())
let spring: string

async function seed(db: MemoDb) {
  spring = await addPlace(db, { kind: 'semester', name: 'Spring 2027', start_date: '2027-01-20', end_date: '2099-05-07' })
  const bio = await addSection(db, { place_id: spring, name: 'Biology 101', color: 'blue' })
  const history = await addSection(db, { place_id: spring, name: 'World History', color: 'teal' })
  await addSection(db, { place_id: spring, name: 'Studio Art', color: 'orange' })
  const task = (title: string, due_date: string | null = null) => addTask(db, { title, due_date, place_id: spring, section_id: bio })
  await task('Late lab', addDays(today, -3))
  await task('Lab today', today)
  await task('Final', addDays(today, 60))
  await task('Someday')
  for (const title of ['Reading 1', 'Reading 2', 'Reading 3']) await setDone(db, await task(title), true)
  await addTask(db, { title: 'Essay', place_id: spring, section_id: history })
  await editSettings(db, { opening: { type: 'place', id: spring } })
}
const column = (name = 'Biology 101') => screen.findByRole('region', { name })

test('tasks fall under headings, with completed ones tucked away', async () => {
  const { user } = await openApp('/', seed)
  const bio = await column()
  expect(await within(bio).findByText('Late lab')).toBeInTheDocument()
  expect(within(bio).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
    'Overdue',
    'This week',
    'Later',
    'No date',
  ])
  expect(within(bio).queryByText('Reading 1')).toBeNull()
  await user.click(within(bio).getByRole('button', { name: 'Completed 3' }))
  expect(within(bio).getByText('Reading 1')).toBeInTheDocument()
})

test('ticking a task completes it, with undo', async () => {
  const { user, db } = await openApp('/', seed)
  const bio = await column()
  await user.click(await within(bio).findByRole('checkbox', { name: 'Finish Lab today' }))
  expect(await within(bio).findByRole('button', { name: 'Completed 4' })).toBeInTheDocument()
  expect(await screen.findByText('Finished Lab today')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await within(bio).findByRole('button', { name: 'Completed 3' })).toBeInTheDocument()
  expect((await db.tasks.toArray()).filter((t) => t.completed_at)).toHaveLength(3)
})

test('a class with nothing to do says so', async () => {
  const { user } = await openApp('/', seed)
  await user.click(await screen.findByRole('button', { name: 'World History' }))
  await user.click(await screen.findByRole('button', { name: 'Studio Art' }))
  expect(await within(await column('Studio Art')).findByText('Nothing due in Studio Art.')).toBeInTheDocument()
})

test('a class name can be tapped, and Memo comes back to the same class', async () => {
  const { user, view } = await openApp('/', seed)
  await user.click(await screen.findByRole('button', { name: 'World History' }))
  expect(screen.getByRole('button', { name: 'World History' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('link', { name: 'All lists' }))
  await user.click(await screen.findByRole('link', { name: 'Spring 2027' }))
  expect(await screen.findByRole('button', { name: 'World History' })).toHaveAttribute('aria-pressed', 'true')
  view.unmount()
})

test('a list shows its tasks the same way', async () => {
  await openApp('/', async (db) => {
    await addTask(db, { title: 'Buy paper', place_id: INBOX, due_date: today })
  })
  expect(await screen.findByText('Buy paper')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 3, name: 'This week' })).toBeInTheDocument()
})

test('an empty list invites a first task', async () => {
  await openApp('/')
  expect(await screen.findByText('Nothing in Inbox.')).toBeInTheDocument()
})

test('left open past midnight, tasks regroup by themselves', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 0, 20, 23, 59, 30))
  await openApp('/', async (db) => {
    await addTask(db, { title: 'Buy paper', place_id: INBOX, due_date: '2027-01-20' })
  })
  await screen.findByText('Buy paper')
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('This week')
  await act(() => vi.advanceTimersByTimeAsync(31_000))
  await waitFor(() => expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Overdue'))
})

test('a timed task turns overdue at its time', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 0, 20, 16, 59, 30))
  await openApp('/', async (db) => {
    await addTask(db, { title: 'Quiz', place_id: INBOX, due_date: '2027-01-20', due_time: '17:00' })
  })
  await screen.findByText('Quiz')
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('This week')
  await act(() => vi.advanceTimersByTimeAsync(31_000))
  await waitFor(() => expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Overdue'))
})
