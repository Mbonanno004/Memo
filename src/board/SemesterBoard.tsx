import { useState } from 'react'
import { Link } from 'react-router'
import { moveTask } from '../data/actions.ts'
import { useDb, useSections, useSettings, useTasks } from '../data/queries.ts'
import type { Place, Section, Task } from '../domain/types.ts'
import { useToast } from '../shell/UndoToast.tsx'
import { useWide } from '../shell/useWide.ts'
import { useQuickAdd, useScreenTarget } from '../task/QuickAdd.tsx'
import { ByDate } from './ByDate.tsx'
import { ClassColumn } from './ClassColumn.tsx'
import { DesktopColumns, type StartDrag } from './DesktopColumns.tsx'
import { rememberedClass, SemesterPager } from './SemesterPager.tsx'
import { useBoardNow } from './useBoardNow.ts'

const VIEW_KEY = (placeId: string) => `memo.view.${placeId}`

/** Whether a semester shows its classes or one list by due date, remembered on this device. */
export function useByDate(placeId: string) {
  const [byDate, setByDate] = useState(() => localStorage.getItem(VIEW_KEY(placeId)) === 'date')
  const toggle = () => {
    localStorage.setItem(VIEW_KEY(placeId), byDate ? 'class' : 'date')
    setByDate(!byDate)
  }
  return [byDate, toggle] as const
}

export function SemesterBoard({ place, byDate }: { place: Place; byDate: boolean }) {
  const db = useDb()
  const wide = useWide()
  const sections = useSections(place.id)
  const tasks = useTasks(place.id)
  const settings = useSettings()
  const now = useBoardNow(tasks)
  const { open } = useQuickAdd()
  const { showUndo } = useToast()
  const [current, setCurrent] = useState<string | null>(null)
  const onScreen = sections?.find((s) => s.id === current) ?? (sections && rememberedClass(place.id, sections))
  useScreenTarget(onScreen ? place.id : null, onScreen?.id)
  if (!sections || !tasks || !settings) return null
  if (!sections.length) {
    return (
      <div className="page-body empty">
        <p>This semester has no classes yet.</p>
        <Link to={`/p/${place.id}/edit`}>Add a class</Link>
      </div>
    )
  }
  if (byDate) return <ByDate tasks={tasks} sections={sections} now={now} />

  // A task with no class, which only an odd sync can leave behind, stays visible in the first one.
  const inClass = (section: Section) =>
    tasks.filter(
      (t) => t.section_id === section.id || (section === sections[0] && !sections.some((s) => s.id === t.section_id)),
    )
  const move = async (task: Task, sectionId: string) => {
    const to = sections.find((s) => s.id === sectionId)
    if (to) showUndo(`Moved ${task.title} to ${to.name}`, await moveTask(db, task.id, { place_id: place.id, section_id: to.id }))
  }
  const column = (section: Section, startDrag?: StartDrag) => (
    <ClassColumn
      tasks={inClass(section)}
      color={section.color}
      now={now}
      weekStart={settings.week_start}
      moving={startDrag && { sections, onMove: (task, to) => void move(task, to), startDrag }}
      empty={
        <>
          <p>Nothing due in {section.name}.</p>
          <button onClick={() => open({ place_id: place.id, section_id: section.id })}>Add one</button>
        </>
      }
    />
  )
  return wide ? (
    <DesktopColumns
      sections={sections}
      countOpen={(s) => inClass(s).filter((t) => !t.completed_at).length}
      onMove={(task, to) => void move(task, to)}
    >
      {column}
    </DesktopColumns>
  ) : (
    <SemesterPager placeId={place.id} sections={sections} onClass={(s) => setCurrent(s.id)}>
      {(section) => column(section)}
    </SemesterPager>
  )
}
