import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { addPlace, editPlace } from '../data/actions.ts'
import { useDb, useSettings } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
import { ReminderPicker } from '../settings/ReminderPicker.tsx'
import { Page } from '../shell/Page.tsx'
import { placeHref } from '../shell/pins.ts'
import { usePinField } from './PinField.tsx'
import { PlaceActions } from './PlaceActions.tsx'
import './places.css'

export function ListForm({ place }: { place?: Place }) {
  const db = useDb()
  const navigate = useNavigate()
  const pin = usePinField(false)
  const [name, setName] = useState(place?.name ?? '')
  const [reminders, setReminders] = useState(place?.reminders ?? null)
  const settings = useSettings()
  const [problem, setProblem] = useState('')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const wrong = name.trim() ? pin.problem : 'Give the list a name.'
    setProblem(wrong)
    if (wrong) return
    let id = place?.id
    if (id) await editPlace(db, id, { name: name.trim(), reminders })
    else {
      id = await addPlace(db, { kind: 'list', name, reminders })
      await pin.apply(id)
    }
    await navigate(placeHref(id))
  }

  return (
    <Page title={place ? `Edit ${place.name}` : 'New list'}>
      <form className="page-body place-form" onSubmit={save} noValidate>
        <label className="field">
          <span>Name</span>
          <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
        </label>
        {!place && pin.field}
        {settings && (
          <ReminderPicker
            label="Reminders"
            value={reminders}
            inherited={{ rules: settings.reminder_defaults.other, from: 'your usual setting' }}
            onChange={setReminders}
          />
        )}
        {problem && <p role="alert" className="problem">{problem}</p>}
        <button className="primary">Save</button>
        {place && <PlaceActions place={place} />}
      </form>
    </Page>
  )
}
