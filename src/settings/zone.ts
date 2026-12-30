const KEY = 'memo.zones-declined'

/** "Pacific time", the same all year round. */
export function zoneName(tz: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts()
  return parts.find((p) => p.type === 'timeZoneName')!.value.replace(/ Time$/, ' time')
}

export const readDeclined = (): string[] => JSON.parse(localStorage.getItem(KEY) ?? '[]')

export function decline(tz: string): string[] {
  const all = [...readDeclined(), tz]
  localStorage.setItem(KEY, JSON.stringify(all))
  return all
}
