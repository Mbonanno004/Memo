import { useSettings, useTasks } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
import { useQuickAdd, useScreenTarget } from '../task/QuickAdd.tsx'
import { ClassColumn } from './ClassColumn.tsx'
import { useBoardNow } from './useBoardNow.ts'

export function ListView({ place }: { place: Place }) {
  const tasks = useTasks(place.id)
  const settings = useSettings()
  const now = useBoardNow(tasks)
  const { open } = useQuickAdd()
  useScreenTarget(place.id)
  if (!tasks || !settings) return null
  return (
    <div className="page-body">
      <ClassColumn
        tasks={tasks}
        now={now}
        weekStart={settings.week_start}
        empty={
          <>
            <p>Nothing in {place.name}.</p>
            <button onClick={() => open()}>Add one</button>
          </>
        }
      />
    </div>
  )
}
