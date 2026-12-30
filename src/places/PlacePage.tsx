import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { ListView } from '../board/ListView.tsx'
import { SemesterBoard, useByDate } from '../board/SemesterBoard.tsx'
import '../board/board.css'
import { restorePlace } from '../data/actions.ts'
import { useDb, usePlaces, useSettings, useTask } from '../data/queries.ts'
import { ByClassIcon, ByDateIcon, EditIcon } from '../shell/icons.tsx'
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
  const wanted = placeId ?? (behind || (task && !task.deleted_at && task.place_id))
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
  const [byDate, toggleByDate] = useByDate(placeId)
  if (!places) return null
  const place = places.find((p) => p.id === placeId)
  if (!place) return <Navigate to="/" replace />
  const actions = (
    <>
      {place.kind !== 'list' && (
        <button className="icon-button" aria-label={byDate ? 'Show by class' : 'Show by due date'} onClick={toggleByDate}>
          {byDate ? <ByClassIcon /> : <ByDateIcon />}
        </button>
      )}
      <Link to={`/p/${place.id}/edit`} aria-label={`Edit ${place.name}`} className="icon-button">
        <EditIcon />
      </Link>
    </>
  )
  return (
    <Page title={place.name} actions={actions}>
      {place.archived_at && (
        <div className="prompt">
          <p>This is archived.</p>
          <button className="primary" onClick={() => void restorePlace(db, place.id)}>Restore</button>
        </div>
      )}
      {place.kind === 'list' ? <ListView place={place} /> : <SemesterBoard place={place} byDate={byDate} />}
    </Page>
  )
}
