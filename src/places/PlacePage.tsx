import { useParams } from 'react-router'
import { usePlaces } from '../data/queries.ts'
import { Page } from '../shell/Page.tsx'

export function PlacePage() {
  const { placeId } = useParams()
  const place = usePlaces()?.find((p) => p.id === placeId)
  if (!place) return null
  return <Page title={place.name}>{null}</Page>
}
