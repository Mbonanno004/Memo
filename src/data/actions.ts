import { deviceTz } from '../domain/dates.ts'
import type { Place, Section, Settings, Task } from '../domain/types.ts'
import type { Rows, TableName } from './backend.ts'
import type { MemoDb } from './db.ts'
import { insert, mutate } from './mutate.ts'

export type Undo = () => Promise<void>

const now = () => new Date().toISOString()
const newRow = () => ({ id: crypto.randomUUID(), rev: 0, created_at: now(), deleted_at: null })

/** Changes a row and returns the change that puts the same fields back. */
async function change<T extends TableName>(db: MemoDb, table: T, id: string, patch: Partial<Rows[T]>): Promise<Undo> {
  const before = (await db[table].get(id as never)) as Rows[T] | undefined
  await mutate(db, table, id, patch)
  const old = Object.fromEntries(Object.keys(patch).map((k) => [k, before![k as keyof Rows[T]]])) as Partial<Rows[T]>
  return () => mutate(db, table, id, old)
}

/** Leaves out what stayed the same, so saving a form can't undo another device's change to a different field. */
async function changeForm<T extends 'places' | 'sections'>(db: MemoDb, table: T, id: string, form: Partial<Rows[T]>): Promise<Undo> {
  const row = (await db[table].get(id)) as Rows[T] | undefined
  const same = (k: string) => JSON.stringify(row?.[k as keyof Rows[T]]) === JSON.stringify(form[k as keyof Rows[T]])
  const patch = Object.fromEntries(Object.entries(form).filter(([k]) => !same(k))) as Partial<Rows[T]>
  return Object.keys(patch).length ? change(db, table, id, patch) : async () => {}
}

async function nextPosition(rows: { position: number; deleted_at: string | null }[]) {
  return Math.max(-1, ...rows.filter((r) => !r.deleted_at).map((r) => r.position)) + 1
}

// Tasks

export interface NewTask {
  title: string
  place_id: string
  section_id?: string | null
  due_date?: string | null
  due_time?: string | null
  notes?: string
}

export async function addTask(db: MemoDb, task: NewTask): Promise<string> {
  const [id] = await addTasks(db, [task])
  return id
}

export async function addTasks(db: MemoDb, tasks: NewTask[]): Promise<string[]> {
  return db.transaction('rw', db.tasks, db.ops, async () => {
    const ids: string[] = []
    const start = Date.now()
    for (const [i, t] of tasks.entries()) {
      const row: Task = {
        ...newRow(),
        // A millisecond apart, so tasks added together keep their order.
        created_at: new Date(start + i).toISOString(),
        place_id: t.place_id,
        section_id: t.section_id ?? null,
        title: t.title.trim(),
        notes: t.notes ?? '',
        due_date: t.due_date ?? null,
        due_time: t.due_time ?? null,
        due_tz: t.due_time ? deviceTz() : null,
        completed_at: null,
        position: 0,
        reminders: null,
      }
      await insert(db, 'tasks', row)
      ids.push(row.id)
    }
    return ids
  })
}

export type TaskEdit = Partial<Pick<Task, 'title' | 'notes' | 'due_date' | 'due_time' | 'reminders'>>

export async function editTask(db: MemoDb, id: string, edit: TaskEdit): Promise<Undo> {
  const patch: Partial<Task> = { ...edit }
  if ('due_date' in edit || 'due_time' in edit) {
    const task = await db.tasks.get(id)
    if (!task) throw new Error(`no task ${id}`)
    const date = edit.due_date !== undefined ? edit.due_date : task.due_date
    const time = date ? (edit.due_time !== undefined ? edit.due_time : task.due_time) : null
    const newTime = edit.due_time !== undefined && edit.due_time !== task.due_time
    patch.due_date = date
    patch.due_time = time
    patch.due_tz = time ? (newTime ? deviceTz() : (task.due_tz ?? deviceTz())) : null
  }
  return change(db, 'tasks', id, patch)
}

export const setDone = (db: MemoDb, id: string, done: boolean) =>
  change(db, 'tasks', id, { completed_at: done ? now() : null })

export const deleteTask = (db: MemoDb, id: string) => change(db, 'tasks', id, { deleted_at: now() })

export const moveTask = (db: MemoDb, id: string, to: { place_id: string; section_id: string | null }) =>
  change(db, 'tasks', id, { place_id: to.place_id, section_id: to.section_id })

// Semesters, boards, and lists

export type NewPlace = Pick<Place, 'kind' | 'name'> & Partial<Pick<Place, 'start_date' | 'end_date' | 'reminders'>>

export async function addPlace(db: MemoDb, place: NewPlace): Promise<string> {
  const row: Place = {
    ...newRow(),
    is_inbox: false,
    kind: place.kind,
    name: place.name.trim(),
    start_date: place.start_date ?? null,
    end_date: place.end_date ?? null,
    archived_at: null,
    position: await nextPosition(await db.places.toArray()),
    reminders: place.reminders ?? null,
  }
  await insert(db, 'places', row)
  return row.id
}

export type PlaceEdit = Partial<Pick<Place, 'name' | 'start_date' | 'end_date' | 'reminders' | 'position'>>
export const editPlace = (db: MemoDb, id: string, edit: PlaceEdit) => changeForm(db, 'places', id, edit)

async function notInbox(db: MemoDb, id: string) {
  if ((await db.places.get(id))?.is_inbox) throw new Error('The Inbox always stays.')
}

export async function archivePlace(db: MemoDb, id: string): Promise<Undo> {
  await notInbox(db, id)
  return change(db, 'places', id, { archived_at: now() })
}

export const restorePlace = (db: MemoDb, id: string) => change(db, 'places', id, { archived_at: null })

/**
 * Deletes a container and the tasks in it. The container goes last because the server
 * keeps one that still holds a task, such as one added on a device we haven't heard from.
 */
async function deleteWithTasks(db: MemoDb, table: 'places' | 'sections', id: string, tasks: Task[]): Promise<Undo> {
  const ids = tasks.filter((t) => !t.deleted_at).map((t) => t.id)
  const deleted_at = now()
  await db.transaction('rw', db.tasks, db[table], db.ops, async () => {
    for (const task of ids) await mutate(db, 'tasks', task, { deleted_at })
    await mutate(db, table, id, { deleted_at })
  })
  return () =>
    db.transaction('rw', db.tasks, db[table], db.ops, async () => {
      await mutate(db, table, id, { deleted_at: null })
      for (const task of ids) await mutate(db, 'tasks', task, { deleted_at: null })
    })
}

export async function deletePlace(db: MemoDb, id: string): Promise<Undo> {
  await notInbox(db, id)
  return deleteWithTasks(db, 'places', id, await db.tasks.where('place_id').equals(id).toArray())
}

// Classes

export type NewSection = Pick<Section, 'place_id' | 'name' | 'color'> & Partial<Pick<Section, 'reminders'>>

export async function addSection(db: MemoDb, section: NewSection): Promise<string> {
  const siblings = await db.sections.where('place_id').equals(section.place_id).toArray()
  const row: Section = {
    ...newRow(),
    place_id: section.place_id,
    name: section.name.trim(),
    color: section.color,
    position: await nextPosition(siblings),
    reminders: section.reminders ?? null,
  }
  await insert(db, 'sections', row)
  return row.id
}

export type SectionEdit = Partial<Pick<Section, 'name' | 'color' | 'reminders'>>
export const editSection = (db: MemoDb, id: string, edit: SectionEdit) => changeForm(db, 'sections', id, edit)

export async function reorderSections(db: MemoDb, ids: string[]): Promise<Undo> {
  return db.transaction('rw', db.sections, db.ops, async () => {
    const undos: Undo[] = []
    for (const [position, id] of ids.entries()) {
      if ((await db.sections.get(id))?.position !== position) undos.push(await change(db, 'sections', id, { position }))
    }
    return async () => {
      for (const undo of undos) await undo()
    }
  })
}

export async function deleteSection(db: MemoDb, id: string): Promise<Undo> {
  return deleteWithTasks(db, 'sections', id, await db.tasks.where('section_id').equals(id).toArray())
}

// Settings

export type SettingsEdit = Partial<Omit<Settings, 'id' | 'rev' | 'created_at' | 'deleted_at'>>

/** Pass a function to build on the settings as they are now, not as they were last drawn. */
export async function editSettings(
  db: MemoDb,
  edit: SettingsEdit | ((settings: Settings) => SettingsEdit),
): Promise<Undo> {
  return db.transaction('rw', db.settings, db.ops, async () => {
    const settings = await db.settings.toCollection().first()
    if (!settings) throw new Error('no settings yet')
    return change(db, 'settings', settings.id, typeof edit === 'function' ? edit(settings) : edit)
  })
}
