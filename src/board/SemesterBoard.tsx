import { useState } from 'react'
import { Link } from 'react-router'
import { useSections, useSettings, useTasks } from '../data/queries.ts'
import type { Place, Section, Task } from '../domain/types.ts'
import { useQuickAdd, useScreenTarget } from '../task/QuickAdd.tsx'
import { ClassColumn } from './ClassColumn.tsx'
import { SemesterPager } from './SemesterPager.tsx'
import { useBoardNow } from './useBoardNow.ts'

export function SemesterBoard({ place }: { place: Place }) {
  const sections = useSections(place.id)
  const tasks = useTasks(place.id)
  const settings = useSettings()
  const now = useBoardNow(tasks)
  const { open } = useQuickAdd()
  const [current, setCurrent] = useState<string | null>(null)
  useScreenTarget(current ? place.id : null, current)
  if (!sections || !tasks || !settings) return null
  if (!sections.length) {
    return (
      <div className="page-body empty">
        <p>This semester has no classes yet.</p>
        <Link to={`/p/${place.id}/edit`}>Add a class</Link>
      </div>
    )
  }
  const inClass = (section: Section, i: number): Task[] =>
    // A task with no class, which only an odd sync can leave behind, stays visible in the first one.
    tasks.filter((t) => t.section_id === section.id || (i === 0 && !sections.some((s) => s.id === t.section_id)))
  return (
    <SemesterPager placeId={place.id} sections={sections} onClass={(s) => setCurrent(s.id)}>
      {(section) => (
        <ClassColumn
          tasks={inClass(section, sections.indexOf(section))}
          color={section.color}
          now={now}
          weekStart={settings.week_start}
          empty={
            <>
              <p>Nothing due in {section.name}.</p>
              <button onClick={() => open({ place_id: place.id, section_id: section.id })}>Add one</button>
            </>
          }
        />
      )}
    </SemesterPager>
  )
}
