import { useState } from 'react'
import { Link } from 'react-router'
import { usePlaces, useSettings } from '../data/queries.ts'
import type { Place } from '../domain/types.ts'
import { PlaceIcon } from './BottomBar.tsx'
import { ChevronIcon, PlusIcon, SettingsIcon } from './icons.tsx'
import { Page } from './Page.tsx'
import { placeHref, resolvePins } from './pins.ts'

export function AllPlaces() {
  const places = usePlaces()
  const settings = useSettings()
  const [showArchived, setShowArchived] = useState(false)
  if (!places || !settings) return null
  const pinned = new Set(resolvePins(settings, places).map((p) => p.place.id))
  const open = places.filter((p) => !p.archived_at)
  const archived = places.filter((p) => p.archived_at)
  const row = (place: Place) => (
    <li key={place.id}>
      <Link to={placeHref(place.id)}>
        <PlaceIcon place={place} />
        <span>{place.name}</span>
      </Link>
    </li>
  )
  const unpinned = open.filter((p) => !pinned.has(p.id))
  return (
    <Page title="All lists">
      <div className="page-body">
        {unpinned.length > 0 && <ul className="rows">{unpinned.map(row)}</ul>}
        <h2 className="group-title">Pinned</h2>
        <ul className="rows">{open.filter((p) => pinned.has(p.id)).map(row)}</ul>
        {archived.length > 0 && (
          <>
            <button className="group-title toggle" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
              <span>Archived</span> <span className="count">{archived.length} <ChevronIcon size={18} /></span>
            </button>
            {showArchived && <ul className="rows">{archived.map(row)}</ul>}
          </>
        )}
        <h2 className="group-title">More</h2>
        <ul className="rows">
          <li><Link to="/new/semester"><PlusIcon /><span>New semester</span></Link></li>
          <li><Link to="/new/list"><PlusIcon /><span>New list</span></Link></li>
          <li><Link to="/settings"><SettingsIcon /><span>Settings</span></Link></li>
        </ul>
      </div>
    </Page>
  )
}
