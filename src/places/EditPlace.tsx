import { useParams } from 'react-router'
import { usePlaces, useSections } from '../data/queries.ts'
import { ListForm } from './ListForm.tsx'
import { SemesterForm } from './SemesterForm.tsx'

export function EditPlace() {
  const { placeId = '' } = useParams()
  const place = usePlaces()?.find((p) => p.id === placeId)
  const sections = useSections(placeId)
  if (!place || !sections) return null
  return place.kind === 'semester' ? <SemesterForm place={place} sections={sections} /> : <ListForm place={place} />
}
