import { useNavigate } from 'react-router'
import { archivePlace, deletePlace } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
import { useToast } from '../shell/UndoToast.tsx'

export const andTasks = (name: string, tasks: number) =>
  tasks === 0 ? `Deleted ${name}` : `Deleted ${name} and ${tasks} ${tasks === 1 ? 'task' : 'tasks'}`

/** Archive and Delete, at the end of the edit pages. */
export function PlaceActions({ place }: { place: Place }) {
  const db = useDb()
  const navigate = useNavigate()
  const { showUndo } = useToast()
  if (place.is_inbox) return null
  const archive = async () => {
    showUndo(`Archived ${place.name}`, await archivePlace(db, place.id))
    await navigate('/')
  }
  const remove = async () => {
    const tasks = await db.tasks.where('place_id').equals(place.id).filter((t) => !t.deleted_at).count()
    showUndo(andTasks(place.name, tasks), await deletePlace(db, place.id))
    await navigate('/')
  }
  return (
    <div className="place-actions">
      {!place.archived_at && <button type="button" className="quiet" onClick={() => void archive()}>Archive</button>}
      <button type="button" className="danger" onClick={() => void remove()}>
        {place.kind === 'semester' ? 'Delete semester' : 'Delete list'}
      </button>
    </div>
  )
}
