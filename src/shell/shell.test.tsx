import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { INBOX, openApp, setWide } from '../../tests/app.tsx'
import { addPlace, archivePlace, deletePlace, editSettings } from '../data/actions.ts'
import type { MemoDb } from '../data/db.ts'
import type { Pin } from '../domain/types.ts'

beforeEach(() => {
  localStorage.clear()
  setWide(false)
})
afterEach(() => vi.unstubAllGlobals())

let spring: string
let errands: string
const pin = (id: string): Pin => ({ type: 'place', id })

async function seed(db: MemoDb) {
  spring = await addPlace(db, { kind: 'semester', name: 'Spring 2027', start_date: '2027-01-20', end_date: '2099-05-07' })
  errands = await addPlace(db, { kind: 'list', name: 'Errands' })
  await editSettings(db, { pins: [pin(spring), pin(INBOX)], opening: pin(spring) })
}
const bar = () => screen.findByRole('navigation', { name: 'Pinned' })

test.each(['/all', '/settings', '/nowhere'])('%s has every pin one tap away', async (route) => {
  const { user } = await openApp(route, seed)
  const links = within(await bar()).getAllByRole('link').map((l) => l.textContent)
  expect(links).toEqual(['Spring 2027', 'Inbox'])
  await user.click(within(await bar()).getByRole('link', { name: 'Spring 2027' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })).toBeInTheDocument()
})

test('opens where the person chose', async () => {
  await openApp('/', seed)
  expect(await screen.findByRole('heading', { level: 1, name: 'Spring 2027' })).toBeInTheDocument()
})

test('opens the Inbox when the chosen place is gone, and drops its pin from the bar', async () => {
  await openApp('/', async (db) => {
    await seed(db)
    await archivePlace(db, spring)
  })
  expect(await screen.findByRole('heading', { level: 1, name: 'Inbox' })).toBeInTheDocument()
  expect(within(await bar()).getAllByRole('link').map((l) => l.textContent)).toEqual(['Inbox'])
})

test('never leaves the bar empty', async () => {
  await openApp('/all', async (db) => {
    await seed(db)
    await editSettings(db, { pins: [pin(errands)] })
    await deletePlace(db, errands)
  })
  expect(within(await bar()).getAllByRole('link').map((l) => l.textContent)).toEqual(['Inbox'])
})

test('a pin from a newer version is hidden and kept', async () => {
  const { user, settings } = await openApp('/settings', async (db) => {
    await seed(db)
    await editSettings(db, { pins: [pin(spring), { type: 'view', view: 'today' }, pin(INBOX)] })
  })
  expect(within(await bar()).getAllByRole('link')).toHaveLength(2)
  await user.click(await screen.findByRole('button', { name: 'Move Inbox up' }))
  await waitFor(async () =>
    expect((await settings()).pins).toEqual([pin(INBOX), { type: 'view', view: 'today' }, pin(spring)]),
  )
})

test('pins can be added, removed, and made the opening place', async () => {
  const { user, settings } = await openApp('/settings', seed)
  await user.selectOptions(await screen.findByLabelText('Add a pin'), 'Errands')
  await waitFor(async () => expect((await settings()).pins).toHaveLength(3))
  await user.click(screen.getByRole('button', { name: 'Unpin Inbox' }))
  await waitFor(async () => expect((await settings()).pins).toEqual([pin(spring), pin(errands)]))
  await user.click(screen.getByRole('radio', { name: 'Open Memo to Errands' }))
  await waitFor(async () => expect((await settings()).opening).toEqual(pin(errands)))
})

test('there is room for five pins and always at least one', async () => {
  const { user, settings } = await openApp('/settings', async (db) => {
    await seed(db)
    const more = []
    for (const name of ['a', 'b', 'c']) more.push(pin(await addPlace(db, { kind: 'list', name })))
    await editSettings(db, { pins: [pin(spring), pin(INBOX), ...more] })
  })
  expect(await screen.findByText('You have five pins, the most that fit. Unpin one to add another.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Add a pin')).toBeNull()
  for (const name of ['a', 'b', 'c', 'Inbox']) await user.click(await screen.findByRole('button', { name: `Unpin ${name}` }))
  await waitFor(async () => expect((await settings()).pins).toEqual([pin(spring)]))
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Unpin/ })).toBeNull())
})

test('everything unpinned is behind the menu button', async () => {
  const { user } = await openApp('/', async (db) => {
    await seed(db)
    const old = await addPlace(db, { kind: 'semester', name: 'Fall 2026' })
    await archivePlace(db, old)
  })
  await user.click(await screen.findByRole('link', { name: 'All lists' }))
  const main = await screen.findByRole('main')
  expect(await within(main).findByRole('link', { name: 'Errands' })).toBeInTheDocument()
  expect(within(main).queryByRole('link', { name: 'Fall 2026' })).toBeNull()
  await user.click(within(main).getByRole('button', { name: 'Archived 1' }))
  expect(within(main).getByRole('link', { name: 'Fall 2026' })).toBeInTheDocument()
  for (const name of ['New semester', 'New list', 'Settings']) expect(within(main).getByRole('link', { name })).toBeInTheDocument()
})

test('a computer gets a sidebar with pins first, then the rest', async () => {
  setWide(true)
  await openApp('/', seed)
  const names = within(await bar()).getAllByRole('link').map((l) => l.textContent)
  expect(names).toEqual(['Spring 2027', 'Inbox', 'Errands', 'New semester', 'New list', 'All lists', 'Settings'])
})

test('the week can start on Sunday', async () => {
  const { user, settings } = await openApp('/settings', seed)
  await user.selectOptions(await screen.findByLabelText('Weeks start on'), 'Sunday')
  await waitFor(async () => expect((await settings()).week_start).toBe(0))
})
