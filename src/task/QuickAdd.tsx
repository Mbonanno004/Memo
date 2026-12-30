import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { addTask, addTasks } from '../data/actions.ts'
import { useDb, usePlaces } from '../data/queries.ts'
import { deviceTz, formatDue, todayIn } from '../domain/dates.ts'
import { parseQuickAdd, splitLines, type QuickAdd as Parsed } from '../domain/quickAdd.ts'
import { CloseIcon, PlusIcon } from '../shell/icons.tsx'
import { isOpen } from '../shell/pins.ts'
import { Sheet } from '../shell/Sheet.tsx'
import { PlacePicker, type Target } from './PlacePicker.tsx'
import './task.css'

interface QuickAddApi {
  /** Without a target, uses the list or class on screen, or the Inbox. */
  open(target?: Target): void
  setScreen(target: Target | null): void
}
const QuickAddContext = createContext<QuickAddApi | null>(null)

export function useQuickAdd(): QuickAddApi {
  const api = useContext(QuickAddContext)
  if (!api) throw new Error('no quick add')
  return api
}

/** Tells the add button which list or class is on screen. */
export function useScreenTarget(place_id: string | null, section_id: string | null = null) {
  const { setScreen } = useQuickAdd()
  useEffect(() => {
    setScreen(place_id ? { place_id, section_id } : null)
    return () => setScreen(null)
  }, [setScreen, place_id, section_id])
}

export function QuickAddProvider({ children }: { children: ReactNode }) {
  const screen = useRef<Target | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const places = usePlaces()
  const inbox = places?.find((p) => p.is_inbox)
  const inboxId = inbox?.id
  const open = useCallback(
    (to?: Target) => setTarget(to ?? screen.current ?? (inboxId ? { place_id: inboxId, section_id: null } : null)),
    [inboxId],
  )
  const setScreen = useCallback((to: Target | null) => {
    screen.current = to
  }, [])
  const api = useMemo(() => ({ open, setScreen }), [open, setScreen])
  const there = places?.find((p) => p.id === target?.place_id)
  return (
    <QuickAddContext value={api}>
      {children}
      {target && inboxId && (
        <QuickAdd
          start={isOpen(there) ? target : { place_id: inboxId, section_id: null }}
          onClose={() => setTarget(null)}
        />
      )}
    </QuickAddContext>
  )
}

export function AddButton({ label }: { label?: string }) {
  const { open } = useQuickAdd()
  return (
    <button className={label ? 'add-button wide' : 'add-button'} aria-label="Add a task" onClick={() => open()}>
      <PlusIcon size={label ? 20 : 26} />
      {label}
    </button>
  )
}

function QuickAdd({ start, onClose }: { start: Target; onClose: () => void }) {
  const db = useDb()
  const input = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState(start)
  const [text, setText] = useState('')
  const [refused, setRefused] = useState<string | null>(null)
  const [lines, setLines] = useState<string[] | null>(null)
  const [added, setAdded] = useState('')

  useEffect(() => input.current?.focus(), [])

  const read = (line: string): Parsed => {
    const parsed = parseQuickAdd(line, new Date())
    return parsed.matched && parsed.matched === refused
      ? { title: line.trim(), due_date: null, due_time: null, matched: null }
      : parsed
  }
  const parsed = read(text)
  const toTask = ({ title, due_date, due_time }: Parsed) => ({ title: title.slice(0, 500), due_date, due_time, ...target })

  const reset = (message: string) => {
    setText('')
    setRefused(null)
    setLines(null)
    setAdded(message)
    input.current?.focus()
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const task = toTask(read(text))
    if (!task.title) return
    reset(`Added ${task.title}`)
    await addTask(db, task)
  }
  const makeAll = async (all: string[]) => {
    reset(`Added ${all.length} tasks`)
    await addTasks(db, all.map((line) => toTask(parseQuickAdd(line, new Date()))))
  }

  return (
    <Sheet title="Add a task" onClose={onClose}>
      <form className="quick-add" onSubmit={(e) => void submit(e)}>
        <input
          ref={input}
          aria-label="New task"
          placeholder="Read chapter 3 by Friday"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={600}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = splitLines(e.clipboardData.getData('text'))
            if (pasted.length < 2) return
            e.preventDefault()
            setLines(pasted)
          }}
        />
        {parsed.matched && (
          <button
            type="button"
            className="chip"
            aria-label={`${formatDue({ ...parsed, due_tz: null }, todayIn(new Date(), deviceTz()))}. Don't use this date`}
            onClick={() => {
              setRefused(parsed.matched)
              input.current?.focus()
            }}
          >
            {formatDue({ ...parsed, due_tz: null }, todayIn(new Date(), deviceTz()))}
            <CloseIcon size={16} />
          </button>
        )}
        {lines && (
          <div className="lines">
            <p>You pasted {lines.length} lines.</p>
            <button type="button" className="primary" onClick={() => void makeAll(lines)}>Make {lines.length} tasks</button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setText((before) => `${before} ${lines.join(' ')}`.trim())
                setLines(null)
                input.current?.focus()
              }}
            >
              Keep as one
            </button>
          </div>
        )}
        <PlacePicker label="Goes in" value={target} onChange={setTarget} />
        <p className="added" role="status">{added}</p>
        <div className="actions">
          <button type="button" className="quiet" onClick={onClose}>Close</button>
          <button className="primary">Add</button>
        </div>
      </form>
    </Sheet>
  )
}
