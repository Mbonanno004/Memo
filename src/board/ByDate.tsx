import { deviceTz, formatDay, todayIn } from '../domain/dates.ts'
import { groupByDay } from '../domain/grouping.ts'
import type { Section, Task } from '../domain/types.ts'
import { TaskCard } from './TaskCard.tsx'

/** Every class mixed together, one heading for each day. */
export function ByDate({ tasks, sections, now }: { tasks: Task[]; sections: Section[]; now: Date }) {
  const today = todayIn(now, deviceTz())
  const days = groupByDay(tasks, now, deviceTz())
  const title = (day: string) => (day === 'overdue' ? 'Overdue' : day === 'none' ? 'No date' : formatDay(day, today))
  return (
    <div className="page-body">
      {!days.length && <div className="empty"><p>Nothing due.</p></div>}
      {days.map(({ day, tasks: list }) => (
        <div key={day}>
          <h3 className="group-title">{title(day)}</h3>
          <ul className="cards">
            {list.map((task) => {
              const section = sections.find((s) => s.id === task.section_id)
              return (
                <TaskCard
                  key={task.id}
                  task={task}
                  color={section?.color}
                  className={section?.name}
                  today={today}
                  overdue={day === 'overdue'}
                />
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
