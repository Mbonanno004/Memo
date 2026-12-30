import { dueInstant, endOfWeek, todayIn } from './dates.ts'
import type { Task } from './types.ts'

export type GroupName = 'overdue' | 'week' | 'later' | 'none' | 'done'
const ORDER: GroupName[] = ['overdue', 'week', 'later', 'none', 'done']

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Due date, then timed before untimed, then time, then the order added. Undated last. */
export function compareTasks(a: Task, b: Task): number {
  return (
    cmp(a.due_date ?? '9999', b.due_date ?? '9999') ||
    cmp(a.due_time ?? '99:99', b.due_time ?? '99:99') ||
    cmp(a.created_at, b.created_at) ||
    cmp(a.id, b.id)
  )
}

export function isOverdue(task: Task, now: Date, today: string): boolean {
  if (task.completed_at || !task.due_date) return false
  const instant = dueInstant(task)
  return instant ? instant <= now : task.due_date < today
}

export function groupTasks(
  tasks: Task[],
  now: Date,
  tz: string,
  weekStart: 0 | 1,
): { name: GroupName; tasks: Task[] }[] {
  const today = todayIn(now, tz)
  const weekEnd = endOfWeek(today, weekStart)
  const groups: Record<GroupName, Task[]> = { overdue: [], week: [], later: [], none: [], done: [] }
  for (const task of tasks) {
    const name: GroupName = task.completed_at
      ? 'done'
      : !task.due_date
        ? 'none'
        : isOverdue(task, now, today)
          ? 'overdue'
          : task.due_date <= weekEnd
            ? 'week'
            : 'later'
    groups[name].push(task)
  }
  for (const name of ORDER) groups[name].sort(compareTasks)
  groups.done.sort((a, b) => cmp(b.completed_at!, a.completed_at!) || cmp(a.id, b.id))
  return ORDER.filter((name) => groups[name].length).map((name) => ({ name, tasks: groups[name] }))
}

export function groupByDay(tasks: Task[], now: Date, tz: string): { day: string; tasks: Task[] }[] {
  const today = todayIn(now, tz)
  const days = new Map<string, Task[]>()
  for (const task of tasks.filter((t) => !t.completed_at).sort(compareTasks)) {
    const day = !task.due_date ? 'none' : isOverdue(task, now, today) ? 'overdue' : task.due_date
    days.set(day, [...(days.get(day) ?? []), task])
  }
  const rank = (day: string) => (day === 'overdue' ? '0' : day === 'none' ? '9999' : day)
  return [...days].map(([day, list]) => ({ day, tasks: list })).sort((a, b) => cmp(rank(a.day), rank(b.day)))
}
