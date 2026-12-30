import type { Task } from '../src/domain/types.ts'

let n = 0
export function makeTask(patch: Partial<Task> = {}): Task {
  n += 1
  return {
    id: `task-${String(n).padStart(4, '0')}`,
    rev: 1,
    created_at: '2027-01-01T00:00:00.000Z',
    deleted_at: null,
    place_id: 'place',
    section_id: null,
    title: `Task ${n}`,
    notes: '',
    due_date: null,
    due_time: null,
    due_tz: null,
    completed_at: null,
    position: 0,
    reminders: null,
    ...patch,
  }
}
