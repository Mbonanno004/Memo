import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Dexie from 'dexie'
import { act } from 'react'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { createTestDb, type TestDb } from '../../tests/db/pg.ts'
import { pgBackend } from '../../tests/db/pgBackend.ts'
import { openApp } from '../../tests/app.tsx'
import { PASSWORD, testServices } from '../../tests/services.ts'
import { App } from '../App.tsx'
import { addPlace, editSettings } from '../data/actions.ts'
import { SignedOutError } from '../data/backend.ts'
import { dbName, openDb } from '../data/db.ts'
import { createSync } from '../data/sync.ts'

let server: TestDb
let ann: string
let ben: string

beforeAll(async () => {
  server = await createTestDb()
})
beforeEach(async () => {
  localStorage.clear()
  history.replaceState(null, '', '/all')
  ann = await server.addUser()
  ben = await server.addUser()
})

const accounts = () => ({ 'ann@example.com': ann, 'ben@example.com': ben })

async function signIn(email: string, password = PASSWORD) {
  await userEvent.type(await screen.findByLabelText('Email'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

/** Leaves a synced list and `extra` unsent ones on this device, as if Memo had been used here. */
async function usedBefore(userId: string, extra: number) {
  const db = openDb(userId)
  const sync = createSync(db, pgBackend(server, userId))
  await sync.now()
  await editSettings(db, { home_tz: 'America/New_York' })
  await addPlace(db, { kind: 'list', name: 'Errands' })
  await sync.now()
  for (let i = 0; i < extra; i++) await addPlace(db, { kind: 'list', name: `Unsent ${i}` })
  db.close()
  localStorage.setItem('memo.account', userId)
}

test('signing in shows your places, and stays signed in', async () => {
  const { services } = testServices(server, accounts())
  const first = render(<App services={services} />)
  await signIn('ann@example.com')
  expect(await screen.findByText('Inbox')).toBeInTheDocument()
  first.unmount()
  render(<App services={services} />)
  expect(await screen.findByText('Inbox')).toBeInTheDocument()
  expect(screen.queryByLabelText('Password')).toBeNull()
})

test('a wrong password says so', async () => {
  render(<App services={testServices(server, accounts()).services} />)
  await signIn('ann@example.com', 'nope')
  expect(await screen.findByRole('alert')).toHaveTextContent("That email and password don't match.")
})

test('there is no way to sign up', () => {
  render(<App services={testServices(server, accounts()).services} />)
  expect(screen.queryByText(/sign up|create an account/i)).toBeNull()
})

test('opens on local data when the sign-in has run out, and keeps waiting changes', async () => {
  await usedBefore(ann, 1)
  const expired = testServices(server, accounts(), (b) => ({
    ...b,
    push: () => Promise.reject(new SignedOutError()),
    pull: () => Promise.reject(new SignedOutError()),
  }))
  render(<App services={expired.services} />)
  expect(await screen.findByText('Errands')).toBeInTheDocument()
  expect(await screen.findByText('Unsent 0')).toBeInTheDocument()
  expect(await screen.findByRole('button', { name: 'Sign in again to sync' })).toBeInTheDocument()
  expect(localStorage.getItem('memo.account')).toBe(ann)
})

test('opens on local data with no connection', async () => {
  await usedBefore(ann, 1)
  const offline = testServices(server, accounts(), (b) => ({
    ...b,
    push: () => Promise.reject(new TypeError('Failed to fetch')),
    pull: () => Promise.reject(new TypeError('Failed to fetch')),
  }))
  render(<App services={offline.services} />)
  expect(await screen.findByText('Unsent 0')).toBeInTheDocument()
  expect(await screen.findByText("Can't reach Memo right now. Changes are saved on this device.")).toBeInTheDocument()
})

test('signing in again picks up where it left off', async () => {
  await usedBefore(ann, 1)
  let expired = true
  const { services } = testServices(server, accounts(), (b) => ({
    ...b,
    push: (d, ops) => (expired ? Promise.reject(new SignedOutError()) : b.push(d, ops)),
  }))
  render(<App services={services} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Sign in again to sync' }))
  expired = false
  await signIn('ann@example.com')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Sign in again to sync' })).toBeNull())
  const rows = await server.query(`select 1 from places where owner = $1 and name = 'Unsent 0'`, [ann])
  expect(rows).toHaveLength(1)
})

test('signing out warns about unsent changes, then clears this device', async () => {
  await usedBefore(ann, 2)
  const { services, calls } = testServices(server, accounts(), (b) => ({
    ...b,
    push: () => Promise.reject(new TypeError('Failed to fetch')),
  }))
  render(<App services={services} />)
  await screen.findByText('Unsent 1')
  await userEvent.click(screen.getByRole('link', { name: 'Settings' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(await screen.findByText("2 changes haven't synced yet. Sign out and lose them?")).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(localStorage.getItem('memo.account')).toBe(ann)
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Sign out and lose them' }))
  expect(await screen.findByLabelText('Password')).toBeInTheDocument()
  expect(calls.signOut).toBe(1)
  await waitFor(async () => expect(await Dexie.exists(dbName(ann))).toBe(false))
})

test("a second account sees none of the first one's lists", async () => {
  await usedBefore(ann, 0)
  localStorage.clear()
  render(<App services={testServices(server, accounts()).services} />)
  await signIn('ben@example.com')
  expect(await screen.findByText('Inbox')).toBeInTheDocument()
  expect(screen.queryByText('Errands')).toBeNull()
})

test('resets a forgotten password by email', async () => {
  const { services, calls, recover } = testServices(server, accounts())
  render(<App services={services} />)
  await userEvent.type(await screen.findByLabelText('Email'), 'ann@example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }))
  expect(await screen.findByText('Check your email for a link to choose a new password.')).toBeInTheDocument()
  expect(calls.reset).toEqual(['ann@example.com'])
  act(() => recover(ann))
  await userEvent.type(await screen.findByLabelText('New password'), 'a long new one')
  await userEvent.click(screen.getByRole('button', { name: 'Save password' }))
  expect(await screen.findByText('Inbox')).toBeInTheDocument()
  expect(calls.newPassword).toEqual(['a long new one'])
})

test('signing out also warns about changes the server refused', async () => {
  const { user } = await openApp('/settings', (db) =>
    db.refused.add({ id: 'x', table: 'tasks', row_id: 't', patch: { title: 'Lab' }, base_rev: 0, at: '2027-01-20T00:00:00Z', reason: 'title_length' }),
  )
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(await screen.findByText("1 change hasn't synced yet. Sign out and lose it?")).toBeInTheDocument()
})
