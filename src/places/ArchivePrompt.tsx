import { useState } from 'react'
import { useNavigate } from 'react-router'
import { archivePlace, editSettings } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import { deviceTz, todayIn } from '../domain/dates.ts'
import type { Place, Settings } from '../domain/types.ts'
import { useNow } from '../domain/useNow.ts'
import { placeHref, placePin, samePin } from '../shell/pins.ts'
import { useToast } from '../shell/UndoToast.tsx'
import { archiveCandidate, newerSemester, readSnoozed, snooze } from './archive.ts'

export function ArchivePrompt({ places, settings }: { places: Place[]; settings: Settings }) {
  const db = useDb()
  const navigate = useNavigate()
  const { showUndo } = useToast()
  const now = useNow()
  const [snoozed, setSnoozed] = useState(readSnoozed)
  const [moveTo, setMoveTo] = useState<{ from: Place; to: Place } | null>(null)

  if (moveTo) {
    const from = placePin(moveTo.from.id)
    const to = placePin(moveTo.to.id)
    const move = async () => {
      await editSettings(db, (s) => {
        const rest = s.pins.filter((p) => !samePin(p, to))
        return {
          pins: rest.some((p) => samePin(p, from)) ? rest.map((p) => (samePin(p, from) ? to : p)) : s.pins,
          opening: samePin(s.opening, from) ? to : s.opening,
        }
      })
      setMoveTo(null)
      await navigate(placeHref(moveTo.to.id))
    }
    return (
      <div className="prompt" role="region" aria-label="Next semester">
        <p>Open Memo to {moveTo.to.name} now?</p>
        <button className="quiet" onClick={() => setMoveTo(null)}>No thanks</button>
        <button className="primary" onClick={() => void move()}>Move the pin</button>
      </div>
    )
  }

  const ended = archiveCandidate(places, todayIn(now, deviceTz()), snoozed, now.getTime())
  if (!ended) return null
  const archive = async () => {
    const undo = await archivePlace(db, ended.id)
    showUndo(`Archived ${ended.name}`, undo)
    const next = newerSemester(places, ended)
    const pin = placePin(ended.id)
    const used = samePin(settings.opening, pin) || settings.pins.some((p) => samePin(p, pin))
    if (next && used) setMoveTo({ from: ended, to: next })
  }
  return (
    <div className="prompt" role="region" aria-label="Semester ended">
      <p>{ended.name} has ended. Archive it?</p>
      <button className="quiet" onClick={() => setSnoozed(snooze(ended.id))}>Not now</button>
      <button className="primary" onClick={() => void archive()}>Archive</button>
    </div>
  )
}
