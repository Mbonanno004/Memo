import type { PointerEvent } from 'react'
import { Link } from 'react-router'
import { setDone } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import { formatDay, formatTime } from '../domain/dates.ts'
import type { ClassColor, Section, Task } from '../domain/types.ts'
import { CheckIcon, MoveIcon } from '../shell/icons.tsx'
import { useToast } from '../shell/UndoToast.tsx'

export interface CardContext {
  today: string
  overdue?: boolean
  /** Where classes sit side by side: the classes this card can go to, and how it gets there. */
  moving?: {
    sections: Section[]
    onMove: (task: Task, sectionId: string) => void
    startDrag: (event: PointerEvent, task: Task) => void
  }
}

export function TaskCard({ task, color = 'blue', className, today, overdue, moving }: CardContext & {
  task: Task
  color?: ClassColor
  /** Shown under the title where classes are mixed. */
  className?: string
}) {
  const db = useDb()
  const { showUndo } = useToast()
  const done = task.completed_at !== null
  const toggle = async () => {
    const undo = await setDone(db, task.id, !done)
    if (!done) showUndo(`Finished ${task.title}`, undo)
  }
  return (
    <li className={`card${done ? ' done' : ''}`} onPointerDown={(e) => moving?.startDrag(e, task)}>
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={`Finish ${task.title}`}
        className="tick"
        onClick={() => void toggle()}
      >
        <span style={{ '--edge': `var(--class-${color})` } as React.CSSProperties}>{done && <CheckIcon size={14} />}</span>
      </button>
      <Link to={`/task/${task.id}`} className="card-body" draggable={false}>
        <span className="card-text">
          <span className="card-title">{task.title}</span>
          {className && <span className="card-class" style={{ color: `var(--class-${color})` }}>{className}</span>}
        </span>
        {task.due_date && (
          <span className={`card-due${overdue ? ' late' : task.due_date === today && !done ? ' today' : ''}`}>
            <span>{formatDay(task.due_date, today)}</span>
            {task.due_time && <span>{formatTime(task.due_time)}</span>}
          </span>
        )}
      </Link>
      {moving && (
        <span className="card-move">
          <MoveIcon size={18} />
          <select aria-label={`Move ${task.title} to`} value="" onChange={(e) => moving.onMove(task, e.target.value)}>
            <option value="" disabled>Move to…</option>
            {moving.sections.filter((s) => s.id !== task.section_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </span>
      )}
    </li>
  )
}
