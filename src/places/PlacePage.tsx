import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { ListView } from '../board/ListView.tsx'
import { SemesterBoard } from '../board/SemesterBoard.tsx'
import '../board/board.css'
import { restorePlace } from '../data/actions.ts'
import { useDb, usePlaces, useSettings, useTask } from '../data/queries.ts'
import { EditIcon } from '../shell/icons.tsx'
import { TaskSheet } from '../task/TaskSheet.tsx'
import { Page } from '../shell/Page.tsx'

/** A list or semester, with a task open over it at /task/:taskId. */
export function PlaceLayout() {
  const { placeId, taskId } = useParams()
  const task = useTask(taskId ?? '')
  const navigate = useNavigate()
  const location = useLocation()
  const settings = useSettings()
  const places = usePlaces()
  // What stays behind an open task, including one that was just deleted or never existed.
  const [behind, setBehind] = useState<string | null>(null)
  const wanted = placeId ?? (behind || task?.place_id)
  if (wanted && wanted !== behind) setBehind(wanted)
  if (!places || !settings || (taskId && task === undefined)) return null

  const close = () => (location.key === 'default' ? navigate(wanted ? `/p/${wanted}` : '/') : navigate(-1))
  return (
    <>
      {wanted ? <PlacePage key={wanted} placeId={wanted} /> : <Page title="Memo">{null}</Page>}
      {taskId && <TaskSheet task={task ?? null} onClose={() => void close()} />}
    </>
  )
}

function PlacePage({ placeId }: { placeId: string }) {
  const db = useDb()
  const places = usePlaces()
  if (!places) return null
  const place = places.find((p) => p.id === placeId)
  if (!place) return <Navigate to="/" replace />
  const edit = (
    <Link to={`/p/${place.id}/edit`} aria-label={`Edit ${place.name}`} className="icon-button">
      <EditIcon />
    </Link>
  )
  return (
    <Page title={place.name} actions={edit}>
      {place.archived_at && (
        <div className="prompt">
          <p>This is archived.</p>
          <button className="primary" onClick={() => void restorePlace(db, place.id)}>Restore</button>
        </div>
      )}
      {place.kind === 'list' ? <ListView place={place} /> : <SemesterBoard place={place} />}
    </Page>
  )
}
