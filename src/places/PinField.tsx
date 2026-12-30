import { useState } from 'react'
import { editSettings } from '../data/actions.ts'
import { useDb, usePlaces, useSettings } from '../data/queries.ts'
import type { Pin } from '../domain/types.ts'
import { hasRoom, placePin, resolvePins, withPin } from '../shell/pins.ts'

/** Whether a new place gets a pin, and which pin gives way when all five slots are full. */
export function usePinField(startOn: boolean) {
  const db = useDb()
  const settings = useSettings()
  const places = usePlaces()
  const [on, setOn] = useState(startOn)
  const [replace, setReplace] = useState('')
  const shown = settings && places ? resolvePins(settings, places) : []
  const full = !!settings && !!places && !hasRoom(settings, places)

  const field = (
    <>
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>Pin it and open Memo here</span>
      </label>
      {on && full && (
        <label className="field">
          <span>Pin it in place of</span>
          <select value={replace} onChange={(e) => setReplace(e.target.value)}>
            <option value="">Choose a pin to replace</option>
            {shown.map((p) => <option key={p.href} value={JSON.stringify(p.pin)}>{p.label}</option>)}
          </select>
        </label>
      )}
    </>
  )
  return {
    field,
    problem: on && full && !replace ? 'You have five pins. Choose one to replace.' : '',
    async apply(id: string) {
      if (!on || !places) return
      const pin = placePin(id)
      const giveWay = replace ? (JSON.parse(replace) as Pin) : undefined
      await editSettings(db, (s) => ({ pins: withPin(s, places, pin, giveWay), opening: pin }))
    },
  }
}
