import { NavLink } from 'react-router'
import type { Place } from '../domain/types.ts'
import { InboxIcon, ListIcon, SemesterIcon } from './icons.tsx'
import type { ResolvedPin } from './pins.ts'

export function PlaceIcon({ place, size }: { place: Place; size?: number }) {
  const Icon = place.is_inbox ? InboxIcon : place.kind === 'list' ? ListIcon : SemesterIcon
  return <Icon size={size} />
}

export function BottomBar({ pins }: { pins: ResolvedPin[] }) {
  return (
    <nav aria-label="Pinned" className="bottom-bar">
      {pins.map(({ href, label, place }) => (
        <NavLink key={href} to={href}>
          <PlaceIcon place={place} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
