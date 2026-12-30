import { randomUUID } from 'node:crypto'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { App } from '../src/App.tsx'
import type { Services } from '../src/auth/services.ts'
import { openDb, type MemoDb } from '../src/data/db.ts'
import type { Place, Settings } from '../src/domain/types.ts'

/** A server that accepts everything and never has news. */
export const quietServices: Services = {
  auth: {
    signIn: async () => '',
    requestReset: async () => {},
    setPassword: async () => {},
    signOut: async () => {},
    onRecovery: () => () => {},
  },
  backend: () => ({
    push: async (_device, ops) => ops.map((op) => ({ id: op.id, status: 'ok' as const })),
    pull: async (rev) => ({ rev, places: [], sections: [], tasks: [], settings: [] }),
    onRemoteChange: () => () => {},
    registerDevice: async () => {},
    removeDevice: async () => {},
    testReminder: async () => {},
  }),
}

export function setWide(wide: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width') ? wide : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

export const INBOX = 'inbox-id'

/** A signed-in account with an Inbox on this device, plus whatever `seed` adds. */
export async function seedAccount(seed?: (db: MemoDb) => Promise<unknown>) {
  const userId = randomUUID()
  const db = openDb(userId)
  const row = { rev: 1, created_at: '2027-01-01T00:00:00.000Z', deleted_at: null }
  await db.places.add({
    ...row, id: INBOX, kind: 'list', is_inbox: true, name: 'Inbox', start_date: null, end_date: null,
    archived_at: null, position: 0, reminders: null,
  } satisfies Place)
  await db.settings.add({
    ...row, id: userId, pins: [{ type: 'place', id: INBOX }], opening: { type: 'place', id: INBOX }, week_start: 1,
    home_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reminder_defaults: { semester: [{ type: 'evening_before', at: '18:00' }, { type: 'before', minutes: 60 }], other: [] },
  } satisfies Settings)
  await seed?.(db)
  localStorage.setItem('memo.account', userId)
  return db
}

export async function openApp(route: string, seed?: (db: MemoDb) => Promise<unknown>, services = quietServices) {
  const db = await seedAccount(seed)
  history.replaceState(null, '', route)
  const user = userEvent.setup()
  const view = render(<App services={services} />)
  return { db, user, view, settings: async () => (await db.settings.toCollection().first())! }
}
