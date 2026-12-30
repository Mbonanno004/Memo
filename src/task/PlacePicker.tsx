import { useLiveQuery } from 'dexie-react-hooks'
import { useDb, usePlaces } from '../data/queries.ts'
import { isOpen } from '../shell/pins.ts'

export interface Target {
  place_id: string
  section_id: string | null
}

const encode = (t: Target) => `${t.place_id}/${t.section_id ?? ''}`
function decode(value: string): Target {
  const [place_id, section_id] = value.split('/')
  return { place_id, section_id: section_id || null }
}

/** Every list and every class, in one menu. */
export function PlacePicker({ label, value, onChange }: { label: string; value: Target; onChange: (to: Target) => void }) {
  const db = useDb()
  const places = usePlaces()
  const sections = useLiveQuery(() => db.sections.filter((s) => !s.deleted_at).toArray(), [db])
  if (!places || !sections) return null
  const offered = places.filter((p) => p.id === value.place_id || isOpen(p))
  return (
    <label className="field">
      <span>{label}</span>
      <select value={encode(value)} onChange={(e) => onChange(decode(e.target.value))}>
        {offered.map((place) => {
          if (place.kind === 'list') {
            return <option key={place.id} value={encode({ place_id: place.id, section_id: null })}>{place.name}</option>
          }
          const classes = sections.filter((s) => s.place_id === place.id).sort((a, b) => a.position - b.position)
          return (
            <optgroup key={place.id} label={place.name}>
              {classes.map((s) => (
                <option key={s.id} value={encode({ place_id: place.id, section_id: s.id })}>{s.name}</option>
              ))}
            </optgroup>
          )
        })}
      </select>
    </label>
  )
}
