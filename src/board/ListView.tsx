import { useSettings, useTasks } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
import { ClassColumn } from './ClassColumn.tsx'
import { useBoardNow } from './useBoardNow.ts'

export function ListView({ place }: { place: Place }) {
  const tasks = useTasks(place.id)
  const settings = useSettings()
  const now = useBoardNow(tasks)
  if (!tasks || !settings) return null
  return (
    <div className="page-body">
      <ClassColumn tasks={tasks} now={now} weekStart={settings.week_start} empty={<p>Nothing in {place.name}.</p>} />
    </div>
  )
}
