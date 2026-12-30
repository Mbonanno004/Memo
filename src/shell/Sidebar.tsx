import { NavLink } from 'react-router'
import type { Place } from '../domain/types.ts'
import { AddButton } from '../task/QuickAdd.tsx'
import { PlaceIcon } from './BottomBar.tsx'
import { MenuIcon, PlusIcon, SettingsIcon } from './icons.tsx'
import { isOpen, placeHref, type ResolvedPin } from './pins.ts'

export function Sidebar({ pins, places }: { pins: ResolvedPin[]; places: Place[] }) {
  const pinned = new Set(pins.map((p) => p.place.id))
  const rest = places.filter((p) => isOpen(p) && !pinned.has(p.id))
  const link = (place: Place) => (
    <NavLink key={place.id} to={placeHref(place.id)}>
      <PlaceIcon place={place} size={20} />
      <span>{place.name}</span>
    </NavLink>
  )
  return (
    <nav aria-label="Pinned" className="sidebar">
      <p className="wordmark">Memo</p>
      <AddButton label="Add a task" />
      {pins.map((p) => link(p.place))}
      {rest.length > 0 && <hr />}
      {rest.map(link)}
      <hr />
      <NavLink to="/new/semester"><PlusIcon size={20} /><span>New semester</span></NavLink>
      <NavLink to="/new/list"><PlusIcon size={20} /><span>New list</span></NavLink>
      <NavLink to="/all"><MenuIcon size={20} /><span>All lists</span></NavLink>
      <NavLink to="/settings"><SettingsIcon size={20} /><span>Settings</span></NavLink>
    </nav>
  )
}
