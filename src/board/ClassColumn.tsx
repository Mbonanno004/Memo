import { useState, type ReactNode } from 'react'
import { deviceTz, todayIn } from '../domain/dates.ts'
import { groupTasks, type GroupName } from '../domain/grouping.ts'
import type { ClassColor, Task } from '../domain/types.ts'
import { ChevronIcon } from '../shell/icons.tsx'
import { TaskCard, type CardContext } from './TaskCard.tsx'

const TITLES: Record<Exclude<GroupName, 'done'>, string> = {
  overdue: 'Overdue',
  week: 'This week',
  later: 'Later',
  none: 'No date',
}

export function ClassColumn({ tasks, color, now, weekStart, empty, moving }: {
  tasks: Task[]
  color?: ClassColor
  now: Date
  weekStart: 0 | 1
  empty: ReactNode
  moving?: CardContext['moving']
}) {
  const [showDone, setShowDone] = useState(false)
  const tz = deviceTz()
  const today = todayIn(now, tz)
  const groups = groupTasks(tasks, now, tz, weekStart)
  const nothingOpen = groups.every((g) => g.name === 'done')
  return (
    <>
      {nothingOpen && <div className="empty">{empty}</div>}
      {groups.map(({ name, tasks: list }) =>
        name === 'done' ? (
          <div key={name}>
            <button className="group-title toggle" aria-expanded={showDone} onClick={() => setShowDone((s) => !s)}>
              <span>Completed</span> <span className="count">{list.length} <ChevronIcon size={18} /></span>
            </button>
            {showDone && <ul className="cards">{list.map((t) => <TaskCard key={t.id} task={t} color={color} today={today} moving={moving} />)}</ul>}
          </div>
        ) : (
          <div key={name}>
            <h3 className="group-title">{TITLES[name]}</h3>
            <ul className="cards">
              {list.map((t) => <TaskCard key={t.id} task={t} color={color} today={today} overdue={name === 'overdue'} moving={moving} />)}
            </ul>
          </div>
        ),
      )}
    </>
  )
}
