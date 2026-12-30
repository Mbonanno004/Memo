import { randomUUID } from 'node:crypto'
import { beforeEach, expect, test } from 'vitest'
import * as actions from './actions.ts'
import { openDb, type MemoDb } from './db.ts'
import { mutate } from './mutate.ts'

let db: MemoDb
let list: string
let inbox: string

beforeEach(async () => {
  db = openDb(randomUUID())
  inbox = randomUUID()
  await db.places.add({
    id: inbox, rev: 1, created_at: '2027-01-01T00:00:00.000Z', deleted_at: null, kind: 'list', is_inbox: true,
    name: 'Inbox', start_date: null, end_date: null, archived_at: null, position: 0, reminders: null,
  })
  list = await actions.addPlace(db, { kind: 'list', name: 'Errands' })
  await db.ops.clear()
})

const ops = async () => (await db.ops.orderBy('seq').toArray()).map(({ table, row_id, patch }) => ({ table, row_id, patch }))
const live = async () => (await db.tasks.toArray()).filter((t) => !t.deleted_at)

test('adding a task saves the task and one change to send', async () => {
  const id = await actions.addTask(db, { title: ' Buy paper ', place_id: list })
  expect(await db.tasks.get(id)).toMatchObject({ title: 'Buy paper', place_id: list, section_id: null, notes: '', rev: 0 })
  expect(await ops()).toEqual([{ table: 'tasks', row_id: id, patch: expect.objectContaining({ title: 'Buy paper', place_id: list }) }])
})

test('a change that fails midway leaves nothing behind', async () => {
  await expect(
    db.transaction('rw', db.tables, async () => {
      await actions.addTask(db, { title: 'Half', place_id: list })
      throw new Error('stop')
    }),
  ).rejects.toThrow('stop')
  await expect(mutate(db, 'tasks', randomUUID(), { title: 'No such task' })).rejects.toThrow()
  expect(await db.tasks.count()).toBe(0)
  expect(await db.ops.count()).toBe(0)
})

test('a change remembers the version of the row it was made on', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list })
  await db.tasks.update(id, { rev: 7 })
  await actions.editTask(db, id, { title: 'B' })
  expect((await db.ops.orderBy('seq').last())!.base_rev).toBe(7)
})

test('deleting can be undone', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list })
  const undo = await actions.deleteTask(db, id)
  expect(await live()).toEqual([])
  await undo()
  expect((await live()).map((t) => t.id)).toEqual([id])
})

test('deleting a list takes its tasks with it, list last, and undo brings back all of it, list first', async () => {
  const ids = await actions.addTasks(db, ['a', 'b', 'c'].map((title) => ({ title, place_id: list })))
  const gone = await actions.addTask(db, { title: 'already deleted', place_id: list })
  await actions.deleteTask(db, gone)
  await db.ops.clear()
  const undo = await actions.deletePlace(db, list)
  expect((await db.places.get(list))!.deleted_at).toBeTruthy()
  expect(await live()).toEqual([])
  expect((await ops()).map((o) => o.table)).toEqual(['tasks', 'tasks', 'tasks', 'places'])
  await db.ops.clear()
  await undo()
  expect((await ops()).map((o) => o.table)).toEqual(['places', 'tasks', 'tasks', 'tasks'])
  expect((await live()).map((t) => t.id).sort()).toEqual([...ids].sort())
})

test('deleting a class takes its tasks with it', async () => {
  const place = await actions.addPlace(db, { kind: 'semester', name: 'Spring' })
  const bio = await actions.addSection(db, { place_id: place, name: 'Biology 101', color: 'teal' })
  const history = await actions.addSection(db, { place_id: place, name: 'World History', color: 'blue' })
  await actions.addTask(db, { title: 'Lab', place_id: place, section_id: bio })
  await actions.addTask(db, { title: 'Essay', place_id: place, section_id: history })
  await actions.deleteSection(db, bio)
  expect((await live()).map((t) => t.title)).toEqual(['Essay'])
})

test('the Inbox cannot be deleted or archived', async () => {
  await expect(actions.deletePlace(db, inbox)).rejects.toThrow()
  await expect(actions.archivePlace(db, inbox)).rejects.toThrow()
})

test('finishing records when, and undo clears it', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list })
  const undo = await actions.setDone(db, id, true)
  expect((await db.tasks.get(id))!.completed_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/)
  await undo()
  expect((await db.tasks.get(id))!.completed_at).toBeNull()
})

test('a due date, time, and zone always travel together', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list, due_date: '2027-02-01', due_time: '17:00' })
  const task = (await db.tasks.get(id))!
  expect(task.due_tz).toBeTruthy()
  await db.ops.clear()
  await actions.editTask(db, id, { due_date: '2027-02-02' })
  await actions.editTask(db, id, { due_date: null })
  expect((await ops()).map((o) => o.patch)).toEqual([
    { due_date: '2027-02-02', due_time: '17:00', due_tz: task.due_tz },
    { due_date: null, due_time: null, due_tz: null },
  ])
})

test('undoing an edit restores only what was edited', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list })
  const undo = await actions.editTask(db, id, { title: 'B' })
  await actions.editTask(db, id, { notes: 'kept' })
  await undo()
  expect(await db.tasks.get(id)).toMatchObject({ title: 'A', notes: 'kept' })
})

test('moving sends place and class together', async () => {
  const id = await actions.addTask(db, { title: 'A', place_id: list })
  await db.ops.clear()
  await actions.moveTask(db, id, { place_id: inbox, section_id: null })
  expect((await ops())[0].patch).toEqual({ place_id: inbox, section_id: null })
})

test('reordering classes changes only the ones that moved', async () => {
  const place = await actions.addPlace(db, { kind: 'semester', name: 'Spring' })
  const ids: string[] = []
  for (const name of ['a', 'b', 'c']) ids.push(await actions.addSection(db, { place_id: place, name, color: 'blue' }))
  await db.ops.clear()
  await actions.reorderSections(db, [ids[0], ids[2], ids[1]])
  expect((await ops()).map((o) => o.row_id)).toEqual([ids[2], ids[1]])
  const names = (await db.sections.toArray()).sort((x, y) => x.position - y.position).map((s) => s.name)
  expect(names).toEqual(['a', 'c', 'b'])
})
