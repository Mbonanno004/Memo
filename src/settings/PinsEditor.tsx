import { editSettings } from '../data/actions.ts'
import { useDb, usePlaces, useSettings } from '../data/queries.ts'
import { ChevronIcon, CloseIcon, UpIcon } from '../shell/icons.tsx'
import { hasRoom, isOpen, placePin, reorderShown, resolvePins, samePin, withPin } from '../shell/pins.ts'

export function PinsEditor() {
  const db = useDb()
  const settings = useSettings()
  const places = usePlaces()
  if (!settings || !places) return null
  const shown = resolvePins(settings, places)
  const unpinned = places.filter((p) => isOpen(p) && !shown.some((s) => s.place.id === p.id))
  const move = (from: number, to: number) =>
    editSettings(db, (now) => ({ pins: reorderShown(now, shown.map((s) => s.pin), from, to) }))

  const addPin = (id: string) => editSettings(db, (now) => ({ pins: withPin(now, places, placePin(id)) }))

  return (
    <section>
      <h2 className="group-title">Pins</h2>
      <p className="hint">These stay one tap away. Memo opens to the one you mark.</p>
      <ul className="rows pins-editor">
        {shown.map(({ pin, label }, i) => (
          <li key={JSON.stringify(pin)}>
            <label>
              <input
                type="radio"
                name="opening"
                aria-label={`Open Memo to ${label}`}
                checked={samePin(settings.opening, pin)}
                onChange={() => void editSettings(db, { opening: pin })}
              />
              <span>{label}</span>
              {samePin(settings.opening, pin) && <small>Opens here</small>}
            </label>
            {i > 0 && (
              <button className="icon-button" aria-label={`Move ${label} up`} onClick={() => void move(i, i - 1)}><UpIcon /></button>
            )}
            {i < shown.length - 1 && (
              <button className="icon-button" aria-label={`Move ${label} down`} onClick={() => void move(i, i + 1)}><ChevronIcon /></button>
            )}
            {shown.length > 1 && (
              <button
                className="icon-button"
                aria-label={`Unpin ${label}`}
                onClick={() => void editSettings(db, (now) => ({ pins: now.pins.length > 1 ? now.pins.filter((p) => !samePin(p, pin)) : now.pins }))}
              >
                <CloseIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!hasRoom(settings, places) ? (
        <p className="hint">You have five pins, the most that fit. Unpin one to add another.</p>
      ) : (
        unpinned.length > 0 && (
          <label className="field">
            <span>Add a pin</span>
            <select
              value=""
              onChange={(e) => void addPin(e.target.value)}
            >
              <option value="" disabled>Choose a list or semester</option>
              {unpinned.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )
      )}
    </section>
  )
}
