import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { deleteTask, editTask, moveTask, setDone } from '../data/actions.ts'
import { useDb, usePlaces, useSections, useSettings } from '../data/queries.ts'
import { effectiveReminders } from '../domain/reminders.ts'
import type { Task } from '../domain/types.ts'
import { usePush } from '../push/usePush.ts'
import { ReminderPicker } from '../settings/ReminderPicker.tsx'
import { CloseIcon } from '../shell/icons.tsx'
import { useSyncStatus } from '../shell/SyncStatus.tsx'
import { Sheet } from '../shell/Sheet.tsx'
import { useToast } from '../shell/UndoToast.tsx'
import { findLinks } from './links.ts'
import { PlacePicker } from './PlacePicker.tsx'
import { useDraft } from './useDraft.ts'
import { WhenInput } from './WhenInput.tsx'
import './task.css'

export function TaskSheet({ task, onClose }: { task: Task | null; onClose: () => void }) {
  return (
    <Sheet title="Task" className="task-sheet" onClose={onClose}>
      {task && !task.deleted_at ? (
        <TaskFields key={task.id} task={task} onClose={onClose} />
      ) : (
        <>
          {task ? <p>This task was deleted.</p> : <NotHere />}
          <div className="actions"><button className="quiet" onClick={onClose}>Close</button></div>
        </>
      )}
    </Sheet>
  )
}

/** Such as a reminder tapped before this device has caught up. */
function NotHere() {
  const { state } = useSyncStatus()
  if (state === 'syncing') return <p>Getting this task…</p>
  return <p>This task isn't on this device{state === 'idle' ? '. It may have been deleted.' : ' yet. It comes with the next sync.'}</p>
}

function TaskFields({ task, onClose }: { task: Task; onClose: () => void }) {
  const db = useDb()
  const { showUndo } = useToast()
  const title = useDraft(task.title, async (text) => {
    const next = text.trim()
    if (next && next !== task.title) await editTask(db, task.id, { title: next })
  })
  const notes = useDraft(task.notes, async (text) => {
    if (text !== task.notes) await editTask(db, task.id, { notes: text })
  })
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [notes.text])

  const remove = async () => {
    await title.flush()
    await notes.flush()
    showUndo(`Deleted ${task.title}`, await deleteTask(db, task.id))
    onClose()
  }
  const links = findLinks(notes.text)

  return (
    <>
      <div className="task-top">
        <label className="check">
          <input
            type="checkbox"
            checked={task.completed_at !== null}
            onChange={(e) => void setDone(db, task.id, e.target.checked)}
          />
          <span>Done</span>
        </label>
        <button className="icon-button" aria-label="Close" onClick={onClose}><CloseIcon /></button>
      </div>
      <input
        className="task-title"
        aria-label="Title"
        maxLength={500}
        value={title.text}
        onChange={(e) => title.change(e.target.value)}
        onBlur={() => void title.flush()}
      />
      <div className="when">
        <WhenInput type="date" label="Due" value={task.due_date} onChange={(due_date) => void editTask(db, task.id, { due_date })} />
        {task.due_date && (
          <WhenInput type="time" label="Time" value={task.due_time} onChange={(due_time) => void editTask(db, task.id, { due_time })} />
        )}
      </div>
      {task.due_date && (
        <div className="when-actions">
          <button className="quiet" onClick={() => void editTask(db, task.id, { due_date: null })}>Remove date</button>
          {task.due_time && (
            <button className="quiet" onClick={() => void editTask(db, task.id, { due_time: null })}>Remove time</button>
          )}
        </div>
      )}
      <PlacePicker label="In" value={task} onChange={(to) => void moveTask(db, task.id, to)} />
      <TaskReminders task={task} />
      <label className="field">
        <span>Notes</span>
        <textarea
          ref={area}
          rows={3}
          maxLength={50_000}
          value={notes.text}
          onChange={(e) => notes.change(e.target.value)}
          onBlur={() => void notes.flush()}
        />
      </label>
      {links.length > 0 && (
        <ul className="links">
          {links.map((url) => (
            <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></li>
          ))}
        </ul>
      )}
      <div className="actions"><button className="danger" onClick={() => void remove()}>Delete</button></div>
    </>
  )
}

function TaskReminders({ task }: { task: Task }) {
  const db = useDb()
  const settings = useSettings()
  const place = usePlaces()?.find((p) => p.id === task.place_id)
  const sections = useSections(task.place_id)
  const { state } = usePush()
  if (!settings || !place || !sections) return null
  const section = sections.find((s) => s.id === task.section_id) ?? null
  const { rules, from } = effectiveReminders(null, section, place, settings)
  const whose = from === 'class' ? `${section!.name}'s setting` : from === 'list' ? `${place.name}'s setting` : 'your usual setting'
  return (
    <>
      <ReminderPicker
        label="Reminders"
        exact
        value={task.reminders}
        inherited={{ rules, from: whose }}
        onChange={(reminders) => void editTask(db, task.id, { reminders })}
      />
      {(state === 'ask' || state === 'needs_install') && (
        <Link className="push-off" to="/settings">Reminders are off on this device. Turn on</Link>
      )}
    </>
  )
}
