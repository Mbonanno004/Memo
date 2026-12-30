import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { addPlace, addSection, deleteSection, editPlace, editSection, reorderSections } from '../data/actions.ts'
import { useDb, useSettings } from '../data/queries.ts'
import { CLASS_COLORS, type ClassColor, type Place, type ReminderRule, type Section } from '../domain/types.ts'
import { ReminderPicker } from '../settings/ReminderPicker.tsx'
import { ChevronIcon, CloseIcon, PlusIcon, UpIcon } from '../shell/icons.tsx'
import { Page } from '../shell/Page.tsx'
import { placeHref } from '../shell/pins.ts'
import { useToast } from '../shell/UndoToast.tsx'
import { usePinField } from './PinField.tsx'
import { andTasks, PlaceActions } from './PlaceActions.tsx'
import './places.css'

interface ClassRow {
  key: string
  /** Missing until the class is saved. */
  id?: string
  name: string
  color: ClassColor
  reminders: ReminderRule[] | null
}

function nextColor(rows: ClassRow[]): ClassColor {
  return CLASS_COLORS.find((c) => !rows.some((r) => r.color === c)) ?? CLASS_COLORS[rows.length % CLASS_COLORS.length]
}
const newRow = (rows: ClassRow[]): ClassRow => ({ key: crypto.randomUUID(), name: '', color: nextColor(rows), reminders: null })

export function SemesterForm({ place, sections = [] }: { place?: Place; sections?: Section[] }) {
  const db = useDb()
  const navigate = useNavigate()
  const { showUndo } = useToast()
  const pin = usePinField(!place)
  const [name, setName] = useState(place?.name ?? '')
  const [start, setStart] = useState(place?.start_date ?? '')
  const [end, setEnd] = useState(place?.end_date ?? '')
  const [rows, setRows] = useState<ClassRow[]>(() =>
    sections.length ? sections.map(({ id, name, color, reminders }) => ({ key: id, id, name, color, reminders })) : [newRow([])],
  )
  const [reminders, setReminders] = useState(place?.reminders ?? null)
  const settings = useSettings()
  const [hasOwn] = useState(sections.some((s) => s.reminders))
  const [problem, setProblem] = useState('')

  const update = (key: string, patch: Partial<ClassRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const move = (from: number, to: number) =>
    setRows((all) => {
      const next = [...all]
      next.splice(to, 0, ...next.splice(from, 1))
      return next
    })
  const remove = async (row: ClassRow, index: number) => {
    setRows((all) => all.filter((r) => r.key !== row.key))
    if (!row.id) return
    const tasks = await db.tasks.where('section_id').equals(row.id).filter((t) => !t.deleted_at).count()
    const undo = await deleteSection(db, row.id)
    showUndo(andTasks(row.name, tasks), async () => {
      await undo()
      setRows((all) => all.toSpliced(index, 0, row))
    })
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const named = rows.filter((r) => r.name.trim())
    const wrong = !name.trim()
      ? 'Give the semester a name.'
      : !named.length
        ? 'Add at least one class.'
        : start && end && end < start
          ? 'The end date is before the start date.'
          : pin.problem
    setProblem(wrong)
    if (wrong) return

    let id = place?.id
    await db.transaction('rw', db.places, db.sections, db.settings, db.ops, async () => {
      const fields = { reminders, start_date: start || null, end_date: end || null }
      if (id) await editPlace(db, id, { name: name.trim(), ...fields })
      else id = await addPlace(db, { kind: 'semester', name, ...fields })
      const order: string[] = []
      for (const row of named) {
        if (!row.id) order.push(await addSection(db, { place_id: id, name: row.name, color: row.color, reminders: row.reminders }))
        else {
          const before = sections.find((s) => s.id === row.id)
          if (before?.name !== row.name.trim() || before.color !== row.color || before.reminders !== row.reminders) {
            await editSection(db, row.id, { name: row.name.trim(), color: row.color, reminders: row.reminders })
          }
          order.push(row.id)
        }
      }
      // A class whose name was cleared keeps its old name and place at the end.
      order.push(...rows.filter((r) => r.id && !r.name.trim()).map((r) => r.id!))
      await reorderSections(db, order)
      if (!place) await pin.apply(id)
    })
    await navigate(placeHref(id!))
  }

  return (
    <Page title={place ? `Edit ${place.name}` : 'New semester'}>
      <form className="page-body place-form" onSubmit={save} noValidate>
        <label className="field">
          <span>Name</span>
          <input value={name} maxLength={200} placeholder="Spring semester" onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="two">
          <label className="field">
            <span>First day</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span>Last day</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <fieldset>
          <legend className="group-title">Classes</legend>
          <ul className="class-rows">
            {rows.map((row, i) => {
              const label = row.name.trim() || `class ${i + 1}`
              return (
                <li key={row.key}>
                  <span className="color-pick" style={{ background: `var(--class-${row.color})` }}>
                    <select
                      aria-label={`Color of ${label}`}
                      value={row.color}
                      onChange={(e) => update(row.key, { color: e.target.value as ClassColor })}
                    >
                      {CLASS_COLORS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </span>
                  <input
                    aria-label={`Class ${i + 1}`}
                    value={row.name}
                    maxLength={200}
                    placeholder="Class name"
                    onChange={(e) => update(row.key, { name: e.target.value })}
                  />
                  {i > 0 && (
                    <button type="button" className="icon-button" aria-label={`Move ${label} up`} onClick={() => move(i, i - 1)}><UpIcon /></button>
                  )}
                  {i < rows.length - 1 && (
                    <button type="button" className="icon-button" aria-label={`Move ${label} down`} onClick={() => move(i, i + 1)}><ChevronIcon /></button>
                  )}
                  <button type="button" className="icon-button" aria-label={`Delete ${label}`} onClick={() => void remove(row, i)}><CloseIcon /></button>
                </li>
              )
            })}
          </ul>
          <button type="button" className="quiet with-icon" onClick={() => setRows((all) => [...all, newRow(all)])}>
            <PlusIcon size={20} /> Add a class
          </button>
        </fieldset>
        {settings && (
          <div className="form-reminders">
            <ReminderPicker
              label="Reminders for this semester"
              value={reminders}
              inherited={{ rules: settings.reminder_defaults.semester, from: 'your usual setting' }}
              onChange={setReminders}
            />
            <details open={hasOwn}>
              <summary>Reminders for each class</summary>
              {rows.filter((r) => r.name.trim()).map((row) => (
                <ReminderPicker
                  key={row.key}
                  label={`Reminders for ${row.name.trim()}`}
                  value={row.reminders}
                  inherited={
                    reminders
                      ? { rules: reminders, from: "this semester's setting" }
                      : { rules: settings.reminder_defaults.semester, from: 'your usual setting' }
                  }
                  onChange={(value) => update(row.key, { reminders: value })}
                />
              ))}
            </details>
          </div>
        )}
        {!place && pin.field}
        {problem && <p role="alert" className="problem">{problem}</p>}
        <button className="primary">Save</button>
        {place && <PlaceActions place={place} />}
      </form>
    </Page>
  )
}
