import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext } from 'react'
import type { Place, Section, Settings, Task } from '../domain/types.ts'
import type { MemoDb } from './db.ts'

export const DbContext = createContext<MemoDb | null>(null)

export function useDb(): MemoDb {
  const db = useContext(DbContext)
  if (!db) throw new Error('no database')
  return db
}

const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at)
const inOrder = <T extends { position: number; created_at: string }>(rows: T[]) =>
  rows.sort((a, b) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1))

// Every hook gives undefined until the first read finishes.

export function usePlaces(): Place[] | undefined {
  const db = useDb()
  return useLiveQuery(async () => inOrder(live(await db.places.toArray())), [db])
}

export function useSections(placeId: string): Section[] | undefined {
  const db = useDb()
  return useLiveQuery(
    async () => inOrder(live(await db.sections.where('place_id').equals(placeId).toArray())),
    [db, placeId],
  )
}

export function useTasks(placeId: string): Task[] | undefined {
  const db = useDb()
  return useLiveQuery(async () => live(await db.tasks.where('place_id').equals(placeId).toArray()), [db, placeId])
}

/** Gives deleted tasks too. null means this device has never had it. */
export function useTask(id: string): Task | null | undefined {
  const db = useDb()
  return useLiveQuery(async () => (await db.tasks.get(id)) ?? null, [db, id])
}

export function useSettings(): Settings | undefined {
  const db = useDb()
  return useLiveQuery(() => db.settings.toCollection().first(), [db])
}
