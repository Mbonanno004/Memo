import Dexie, { liveQuery, type Table } from 'dexie'
import { SignedOutError, TABLES, UnreadableError, type Backend, type Op, type OpResult } from './backend.ts'
import { deviceId, type MemoDb } from './db.ts'

export interface SyncStatus {
  state: 'idle' | 'syncing' | 'offline' | 'signed_out' | 'error'
  /** Changes saved on this device and not sent yet. */
  waiting: number
  /** Changes the server wouldn't accept. */
  refused: number
}

export interface Sync {
  start(): void
  stop(): void
  now(): Promise<void>
  status: { get(): SyncStatus; subscribe(listener: () => void): () => void }
}

const BATCH = 200
const SEND_AFTER = 300
const MAX_WAIT = 5 * 60_000

const locked = <T>(name: string, run: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request(name, run) as Promise<T>) : run()

/** Puts one change on top of the device's copy, making the row if this change created it. */
async function applyLocally(db: MemoDb, op: Op) {
  const table = db[op.table] as unknown as Table<object, string>
  const row = await table.get(op.row_id)
  if (row) await table.put({ ...row, ...op.patch })
  else if ('created_at' in op.patch) {
    const extra = op.table === 'places' ? { is_inbox: false } : {}
    await table.put({ id: op.row_id, rev: 0, deleted_at: null, ...extra, ...op.patch })
  }
}

/** Signing out or leaving closes the database, sometimes in the middle of a sync. */
const quietIfClosed = async (run: () => Promise<void>) => {
  try {
    await run()
  } catch (error) {
    if (!(error instanceof Dexie.DatabaseClosedError)) throw error
  }
}

export function createSync(db: MemoDb, backend: Backend): Sync {
  let status: SyncStatus = { state: 'idle', waiting: 0, refused: 0 }
  const listeners = new Set<() => void>()
  const set = (patch: Partial<SyncStatus>) => {
    const next = { ...status, ...patch }
    if (next.state === status.state && next.waiting === status.waiting && next.refused === status.refused) return
    status = next
    for (const listener of listeners) listener()
  }
  const count = async () => set({ waiting: await db.ops.count(), refused: await db.refused.count() })

  let running: Promise<void> | null = null
  let again = false
  let failures = 0
  let started = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let cleanups: (() => void)[] = []

  /** One change the server can't read would hold up all the others, so then they go one by one. */
  async function send(device: string, ops: Op[]): Promise<OpResult[]> {
    try {
      return await backend.push(device, ops)
    } catch (error) {
      if (!(error instanceof UnreadableError)) throw error
      if (ops.length === 1) return [{ id: ops[0].id, status: 'refused', reason: 'unreadable' }]
      const results: OpResult[] = []
      for (const op of ops) results.push(...(await send(device, [op])))
      return results
    }
  }

  async function push(): Promise<Op[]> {
    const device = await deviceId(db)
    const refused: Op[] = []
    // Only what was waiting at the start, so constant typing can't hold off the pull.
    const last = (await db.ops.orderBy('seq').last())?.seq
    while (last !== undefined) {
      const batch = await db.ops.where('seq').belowOrEqual(last).limit(BATCH).toArray()
      if (!batch.length) break
      const results = await send(device, batch.map(({ seq: _seq, ...op }) => op))
      const byId = new Map(results.map((r) => [r.id, r]))
      await db.transaction('rw', db.ops, db.refused, async () => {
        for (const { seq, ...op } of batch) {
          const result = byId.get(op.id)
          if (!result) throw new Error('the server left out a change')
          if (result.status === 'refused') {
            await db.refused.put({ ...op, reason: result.reason ?? 'unknown' })
            refused.push(op)
          }
          await db.ops.delete(seq)
        }
      })
    }
    return refused
  }

  async function pull(refused: Op[]) {
    const cursor = ((await db.meta.get('cursor')) as number | undefined) ?? 0
    const pulled = await backend.pull(cursor)
    await db.transaction('rw', db.tables, async () => {
      for (const name of TABLES) await (db[name] as unknown as Table).bulkPut(pulled[name])
      // Changes made since the push are still waiting: keep them on top of what came in.
      const waiting = await db.ops.orderBy('seq').toArray()
      const changed = new Set(TABLES.flatMap((name) => pulled[name].map((row) => row.id)))
      for (const op of waiting) if (changed.has(op.row_id)) await applyLocally(db, op)
      // A new row the server refused was never stored there, so it goes from here too.
      const stillWaiting = new Set(waiting.map((op) => op.row_id))
      for (const op of refused) {
        const row = await db[op.table].get(op.row_id as never)
        if (row?.rev === 0 && !stillWaiting.has(op.row_id)) await db[op.table].delete(op.row_id as never)
      }
      await db.meta.put(pulled.rev, 'cursor')
    })
  }

  async function run() {
    if (navigator.onLine === false) {
      await count()
      set({ state: 'offline' })
      return
    }
    set({ state: 'syncing' })
    let state: SyncStatus['state'] = 'idle'
    try {
      await locked(`memo-sync-${db.name}`, async () => pull(await push()))
      failures = 0
    } catch (error) {
      if (error instanceof Dexie.DatabaseClosedError) throw error
      if (error instanceof SignedOutError) state = 'signed_out'
      else {
        state = (navigator.onLine as boolean) === false ? 'offline' : 'error'
        failures += 1
        schedule(Math.min(MAX_WAIT, 1000 * 2 ** failures))
        if (!(error instanceof TypeError)) console.error('Sync failed', error)
      }
    }
    if (!db.isOpen()) return
    await count()
    set({ state })
  }

  function now(): Promise<void> {
    if (running) {
      again = true
      return running
    }
    clearTimeout(timer)
    running = quietIfClosed(async () => {
      do {
        again = false
        await run()
      } while (again && status.state === 'idle')
    }).finally(() => {
      running = null
    })
    return running
  }

  function schedule(delay: number) {
    if (!started) return
    clearTimeout(timer)
    timer = setTimeout(() => void now(), delay)
  }

  return {
    now,
    start() {
      if (started) return
      started = true
      const wake = () => document.visibilityState === 'visible' && void now()
      const online = () => void now()
      const offline = () => set({ state: 'offline' })
      window.addEventListener('online', online)
      window.addEventListener('offline', offline)
      document.addEventListener('visibilitychange', wake)
      let newest = -1
      const outbox = liveQuery(async () => ({
        newest: (await db.ops.orderBy('seq').last())?.seq ?? -1,
        waiting: await db.ops.count(),
        refused: await db.refused.count(),
      })).subscribe({
        next: (seen) => {
          set({ waiting: seen.waiting, refused: seen.refused })
          if (seen.newest > newest && failures === 0) schedule(SEND_AFTER)
          newest = Math.max(newest, seen.newest)
        },
        error: (error) => {
          if (!(error instanceof Dexie.DatabaseClosedError)) console.error(error)
        },
      })
      cleanups = [
        () => window.removeEventListener('online', online),
        () => window.removeEventListener('offline', offline),
        () => document.removeEventListener('visibilitychange', wake),
        () => outbox.unsubscribe(),
        backend.onRemoteChange(() => schedule(SEND_AFTER)),
      ]
      void now()
    },
    stop() {
      started = false
      clearTimeout(timer)
      for (const clean of cleanups) clean()
      cleanups = []
    },
    status: {
      get: () => status,
      subscribe(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
  }
}

export async function retryRefused(db: MemoDb, id: string): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const refused = await db.refused.get(id)
    if (!refused) return
    const { reason: _reason, ...op } = refused
    await db.refused.delete(id)
    // A new ID, because the server remembers its answer to the old one.
    const again = { ...op, id: crypto.randomUUID(), at: new Date().toISOString() }
    await db.ops.add(again)
    await applyLocally(db, again)
  })
}

export const discardRefused = (db: MemoDb, id: string) => db.refused.delete(id)
