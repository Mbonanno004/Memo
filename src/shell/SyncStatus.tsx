import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useState, useSyncExternalStore } from 'react'
import { SignIn } from '../auth/SignIn.tsx'
import type { RefusedOp } from '../data/db.ts'
import { useDb } from '../data/queries.ts'
import { discardRefused, retryRefused, type Sync } from '../data/sync.ts'
import { Sheet } from './Sheet.tsx'
import './sync-status.css'

export const SyncContext = createContext<Sync | null>(null)

export function useSync(): Sync {
  const sync = useContext(SyncContext)
  if (!sync) throw new Error('no sync')
  return sync
}

export function useSyncStatus() {
  const { status } = useSync()
  return useSyncExternalStore(status.subscribe, status.get)
}

const REASONS: Record<string, string> = {
  title_length: 'The title is empty or longer than 500 characters.',
  name_length: 'The name is empty or too long.',
  notes_length: 'The notes are too long.',
  dates_in_order: 'The end date is before the start date.',
  place_not_found: 'Its list no longer exists.',
}

const nameOf = (op: RefusedOp) => {
  const name = op.patch.title ?? op.patch.name
  return typeof name === 'string' && name ? name.slice(0, 80) : 'A change'
}

function Refused({ onClose }: { onClose: () => void }) {
  const db = useDb()
  const refused = useLiveQuery(() => db.refused.toArray(), [db]) ?? []
  return (
    <Sheet title="Changes that couldn't be saved" onClose={onClose}>
      <h2>Changes that couldn't be saved</h2>
      <ul className="refused">
        {refused.map((op) => (
          <li key={op.id}>
            <p>{nameOf(op)}</p>
            <p className="why">{REASONS[op.reason] ?? "Memo's server didn't accept it."}</p>
            <button className="quiet" onClick={() => void retryRefused(db, op.id)}>Try again</button>
            <button className="danger" onClick={() => void discardRefused(db, op.id)}>Discard</button>
          </li>
        ))}
      </ul>
      <div className="actions"><button className="quiet" onClick={onClose}>Close</button></div>
    </Sheet>
  )
}

export function SyncStatus() {
  const sync = useSync()
  const { state, refused } = useSyncStatus()
  const [open, setOpen] = useState<'sign-in' | 'refused' | null>(null)
  // Stays up while a retry runs, so the message doesn't flicker.
  const [last, setLast] = useState(state)
  if (state !== 'syncing' && state !== last) setLast(state)

  return (
    <div className="sync-status" role="status">
      {last === 'offline' && <p>Offline. Changes are saved on this device.</p>}
      {last === 'error' && <p>Can't reach Memo right now. Changes are saved on this device.</p>}
      {last === 'signed_out' && <button onClick={() => setOpen('sign-in')}>Sign in again to sync</button>}
      {refused > 0 && (
        <button onClick={() => setOpen('refused')}>
          {refused === 1 ? "1 change couldn't be saved" : `${refused} changes couldn't be saved`}
        </button>
      )}
      {open === 'sign-in' && (
        <Sheet title="Sign in again" onClose={() => setOpen(null)}>
          <h2>Sign in again</h2>
          <SignIn
            onDone={() => {
              setOpen(null)
              void sync.now()
            }}
          />
        </Sheet>
      )}
      {open === 'refused' && <Refused onClose={() => setOpen(null)} />}
    </div>
  )
}
