import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { addPlace, editPlace } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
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
  const [problem, setProblem] = useState('')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const wrong = name.trim() ? pin.problem : 'Give the list a name.'
    setProblem(wrong)
    if (wrong) return
    let id = place?.id
    if (id) await editPlace(db, id, { name: name.trim() })
    else {
      id = await addPlace(db, { kind: 'list', name })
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
        {problem && <p role="alert" className="problem">{problem}</p>}
        <button className="primary">Save</button>
        {place && <PlaceActions place={place} />}
      </form>
    </Page>
  )
}
