import { useState } from 'react'
import { useDb } from '../data/queries.ts'
import { forgetPush } from '../push/register.ts'
import { useBackend } from '../push/usePush.ts'
import { Sheet } from '../shell/Sheet.tsx'
import { useAccount } from './session.ts'

export function SignOut() {
  const { signOut } = useAccount()
  const db = useDb()
  const [waiting, setWaiting] = useState(0)
  const backend = useBackend()
  const goodbye = async () => {
    // First, while the server still knows who is asking.
    await forgetPush(backend).catch(() => {})
    await signOut()
  }
  const leave = async () => {
    const unsent = (await db.ops.count()) + (await db.refused.count())
    if (unsent) setWaiting(unsent)
    else await goodbye()
  }
  return (
    <>
      <button className="danger" onClick={() => void leave()}>Sign out</button>
      {waiting > 0 && (
        <Sheet title="Sign out" onClose={() => setWaiting(0)}>
          <p>
            {waiting === 1
              ? "1 change hasn't synced yet. Sign out and lose it?"
              : `${waiting} changes haven't synced yet. Sign out and lose them?`}
          </p>
          <div className="actions">
            <button className="quiet" onClick={() => setWaiting(0)}>Cancel</button>
            <button className="danger" onClick={() => void goodbye()}>
              {waiting === 1 ? 'Sign out and lose it' : 'Sign out and lose them'}
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
