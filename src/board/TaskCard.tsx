import { Link } from 'react-router'
import { setDone } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import { formatDay, formatTime } from '../domain/dates.ts'
import type { ClassColor, Task } from '../domain/types.ts'
import { CheckIcon } from '../shell/icons.tsx'
import { useToast } from '../shell/UndoToast.tsx'

export interface CardContext {
  today: string
  overdue?: boolean
}

export function TaskCard({ task, color = 'blue', className, today, overdue }: CardContext & {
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
    <li className={`card${done ? ' done' : ''}`}>
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={`Finish ${task.title}`}
        className="tick"
        onClick={() => void toggle()}
      >
        <span style={{ '--edge': `var(--class-${color})` } as React.CSSProperties}>{done && <CheckIcon size={14} />}</span>
      </button>
      <Link to={`/task/${task.id}`} className="card-body">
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
    </li>
  )
}
