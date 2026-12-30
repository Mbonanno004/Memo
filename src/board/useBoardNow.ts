import { dueInstant } from '../domain/dates.ts'
import type { Task } from '../domain/types.ts'
import { useNow } from '../domain/useNow.ts'

/** The current time, also moving on at the moment each timed task becomes overdue. */
export function useBoardNow(tasks: Task[] = []): Date {
  return useNow(tasks.filter((t) => !t.completed_at).map(dueInstant).filter((d) => d !== null))
}
