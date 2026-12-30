import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router'
import type { Services } from './auth/services.ts'
import { AccountContext, useAccountState } from './auth/session.ts'
import { Welcome } from './auth/SignIn.tsx'
import { editSettings } from './data/actions.ts'
import { openDb, type MemoDb } from './data/db.ts'
import { DbContext, useSettings } from './data/queries.ts'
import { createSync, type Sync } from './data/sync.ts'
import type { Backend } from './data/backend.ts'
import { deviceTz } from './domain/dates.ts'
import { refreshPush } from './push/register.ts'
import { BackendContext } from './push/usePush.ts'
import { SyncContext, SyncStatus } from './shell/SyncStatus.tsx'
import { Shell } from './shell/Shell.tsx'

export function App({ services }: { services: Services }) {
  const account = useAccountState(services)
  return (
    <AccountContext value={account}>
      {account.userId && !account.choosingPassword ? (
        <Workspace key={account.userId} services={services} userId={account.userId} />
      ) : (
        <Welcome />
      )}
    </AccountContext>
  )
}

function Workspace({ services, userId }: { services: Services; userId: string }) {
  const [open, setOpen] = useState<{ db: MemoDb; sync: Sync; backend: Backend } | null>(null)
  useEffect(() => {
    const db = openDb(userId)
    const backend = services.backend(userId)
    const sync = createSync(db, backend)
    sync.start()
    setOpen({ db, sync, backend })
    // Without a connection this waits for the next time Memo opens.
    refreshPush(backend).catch(() => {})
    return () => {
      sync.stop()
      db.close()
    }
  }, [services, userId])
  if (!open) return null
  return (
    <DbContext value={open.db}>
      <SyncContext value={open.sync}>
        <BackendContext value={open.backend}>
          <Ready db={open.db} />
        </BackendContext>
      </SyncContext>
    </DbContext>
  )
}

function Ready({ db }: { db: MemoDb }) {
  const settings = useSettings()
  const needsZone = settings !== undefined && settings.home_tz === null
  useEffect(() => {
    if (needsZone) void editSettings(db, { home_tz: deviceTz() })
  }, [db, needsZone])

  // Only the very first sign-in on a device gets here without settings.
  if (!settings) {
    return (
      <main className="welcome">
        <h1>Memo</h1>
        <p>Getting your tasks…</p>
        <SyncStatus />
      </main>
    )
  }
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}
