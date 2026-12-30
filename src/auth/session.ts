import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { MemoDb, dbName } from '../data/db.ts'
import type { Services } from './services.ts'

const KEY = 'memo.account'

export interface Account {
  userId: string | null
  /** True after arriving from a reset link, until a new password is saved. */
  choosingPassword: boolean
  signIn(email: string, password: string): Promise<void>
  requestReset(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  /** Deletes this device's copy, including anything not sent. Ask first. */
  signOut(): Promise<void>
}

/**
 * Who is using this device. It changes only when someone signs in or out. A sign-in that
 * has run out does not count, because tasks must stay readable and writable without one.
 */
export function useAccountState(services: Services): Account {
  const [userId, setUserId] = useState(() => localStorage.getItem(KEY))
  const [recovering, setRecovering] = useState<string | null>(null)

  const remember = useCallback((id: string | null) => {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
    setUserId(id)
  }, [])

  useEffect(() => services.auth.onRecovery(setRecovering), [services])

  useEffect(() => {
    const otherTab = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setUserId(localStorage.getItem(KEY))
    }
    window.addEventListener('storage', otherTab)
    return () => window.removeEventListener('storage', otherTab)
  }, [])

  return {
    userId,
    choosingPassword: recovering !== null,
    async signIn(email, password) {
      remember(await services.auth.signIn(email.trim(), password))
      // Asks the browser not to clear tasks when space runs low.
      void navigator.storage?.persist?.()
    },
    requestReset: (email) => services.auth.requestReset(email.trim()),
    async setPassword(password) {
      await services.auth.setPassword(password)
      remember(recovering)
      setRecovering(null)
    },
    async signOut() {
      const leaving = userId
      await services.auth.signOut().catch(() => {})
      remember(null)
      if (leaving) await new MemoDb(dbName(leaving)).delete()
    },
  }
}

export const AccountContext = createContext<Account | null>(null)

export function useAccount(): Account {
  const account = useContext(AccountContext)
  if (!account) throw new Error('no account')
  return account
}
