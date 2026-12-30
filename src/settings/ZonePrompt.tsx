import { useState } from 'react'
import { editSettings } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import { deviceTz } from '../domain/dates.ts'
import type { Settings } from '../domain/types.ts'
import { decline, readDeclined, zoneName } from './zone.ts'

/** Asks once for each time zone this device turns up in. */
export function ZonePrompt({ settings }: { settings: Settings }) {
  const db = useDb()
  const [declined, setDeclined] = useState(readDeclined)
  const here = deviceTz()
  if (!settings.home_tz || declined.includes(here) || zoneName(here) === zoneName(settings.home_tz)) return null
  return (
    <div className="prompt" role="region" aria-label="Time zone">
      <p>Move reminder times to {zoneName(here)}?</p>
      <button className="quiet" onClick={() => setDeclined(decline(here))}>Not now</button>
      <button className="primary" onClick={() => void editSettings(db, { home_tz: here })}>Move them</button>
    </div>
  )
}
