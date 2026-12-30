import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openApp, setWide } from '../../tests/app.tsx'
import { addPlace, addSection, addTask, editSettings, setDone } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'

beforeEach(() => {
  localStorage.clear()
  setWide(false)
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
  vi.setSystemTime(new Date(2027, 0, 20, 10, 0))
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
  const add = (title: string, section_id: string, due_date?: string) => addTask(db, { title, place_id: spring, section_id, due_date })
  await add('Lab', bio, '2027-01-22')
  await add('Sketch', art, '2027-01-22')
  await add('Portfolio', art, '2027-01-10')
  await add('Reading', bio, '2027-01-28')
  await add('Goggles', bio)
  await setDone(db, await add('Old', bio, '2027-01-22'), true)
  await editSettings(db, { opening: { type: 'place', id: spring } })
}

test('mixes classes by due date, and remembers the choice', async () => {
  const { user } = await openApp('/', seed)
  await user.click(await screen.findByRole('button', { name: 'Show by due date' }))
  const main = screen.getByRole('main')
  expect((await within(main).findAllByRole('heading', { level: 3 })).map((h) => h.textContent)).toEqual([
    'Overdue', 'Fri, Jan 22', 'Thu, Jan 28', 'No date',
  ])
  const lab = within(main).getByRole('link', { name: /Lab/ })
  expect(within(lab).getByText('Biology 101')).toBeInTheDocument()
  expect(within(main).queryByText('Old')).toBeNull()
  await user.click(screen.getByRole('link', { name: 'All lists' }))
  await user.click(await screen.findByRole('link', { name: 'Spring 2027' }))
  await user.click(await screen.findByRole('button', { name: 'Show by class' }))
  expect(await screen.findByRole('region', { name: 'Biology 101' })).toBeInTheDocument()
})

test('a computer shows every class side by side', async () => {
  setWide(true)
  await openApp('/', seed)
  expect(await within(await screen.findByRole('region', { name: 'Biology 101' })).findByText('Lab')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Studio Art' })).getByText('Sketch')).toBeInTheDocument()
})

test('a task moves to another class from its menu, with undo', async () => {
  setWide(true)
  const { user, db } = await openApp('/', seed)
  await user.selectOptions(await screen.findByLabelText('Move Lab to'), 'Studio Art')
  const inArt = async () => (await db.tasks.toArray()).find((t) => t.title === 'Lab')!.section_id === art
  await waitFor(async () => expect(await inArt()).toBe(true))
  expect(await screen.findByText('Moved Lab to Studio Art')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(async () => expect(await inArt()).toBe(false))
})
