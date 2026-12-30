import { Link, Navigate, useParams } from 'react-router'
import { ListView } from '../board/ListView.tsx'
import { SemesterBoard } from '../board/SemesterBoard.tsx'
import '../board/board.css'
import { restorePlace } from '../data/actions.ts'
import { useDb, usePlaces } from '../data/queries.ts'
import { EditIcon } from '../shell/icons.tsx'
import { Page } from '../shell/Page.tsx'

export function PlacePage() {
  const db = useDb()
  const { placeId = '' } = useParams()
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
