import type { Pin, Place, Settings } from '../domain/types.ts'

export const MAX_PINS = 5

export interface ResolvedPin {
  pin: Pin
  label: string
  href: string
  place: Place
}

export const placeHref = (id: string) => `/p/${id}`
export const isOpen = (place: Place | undefined): place is Place => !!place && !place.deleted_at && !place.archived_at
export const samePin = (a: Pin | null, b: Pin | null) => JSON.stringify(a) === JSON.stringify(b)
export const placePin = (id: string): Pin => ({ type: 'place', id })

function resolve(pin: Pin, places: Place[]): ResolvedPin | null {
  if (pin.type !== 'place') return null // a view that this version doesn't have
  const place = places.find((p) => p.id === pin.id)
  return isOpen(place) ? { pin, label: place.name, href: placeHref(place.id), place } : null
}

/** The pins to show. What's stored stays as it is, so a restored semester gets its pin back. */
export function resolvePins(settings: Settings, places: Place[]): ResolvedPin[] {
  const shown = settings.pins.map((pin) => resolve(pin, places)).filter((p) => p !== null)
  if (shown.length) return shown
  const inbox = places.find((p) => p.is_inbox)
  return inbox ? [resolve(placePin(inbox.id), places)!] : []
}

export function openingHref(settings: Settings, places: Place[]): string {
  const opening = settings.opening && resolve(settings.opening, places)
  if (opening) return opening.href
  const inbox = places.find((p) => p.is_inbox)
  return inbox ? placeHref(inbox.id) : '/all'
}

/** Pins that hold a slot: those showing, and views this version doesn't have. */
const holdsSlot = (pin: Pin, places: Place[]) => pin.type !== 'place' || resolve(pin, places) !== null

export const hasRoom = (settings: Settings, places: Place[]) =>
  settings.pins.filter((pin) => holdsSlot(pin, places)).length < MAX_PINS

/** Adds a pin. When five already hold a slot, `replace` says which one gives way. */
export function withPin(settings: Settings, places: Place[], pin: Pin, replace?: Pin): Pin[] {
  if (settings.pins.some((p) => samePin(p, pin))) return settings.pins
  if (replace) return settings.pins.map((p) => (samePin(p, replace) ? pin : p))
  const kept = settings.pins.length < MAX_PINS ? settings.pins : settings.pins.filter((p) => holdsSlot(p, places))
  return kept.length < MAX_PINS ? [...kept, pin] : kept
}

/** Puts the showing pins in a new order and leaves hidden ones where they are. */
export function reorderShown(settings: Settings, shown: Pin[], from: number, to: number): Pin[] {
  const next = [...shown]
  next.splice(to, 0, ...next.splice(from, 1))
  const isShown = (pin: Pin) => shown.some((s) => samePin(s, pin))
  return settings.pins.map((pin) => (isShown(pin) ? next.shift()! : pin))
}
