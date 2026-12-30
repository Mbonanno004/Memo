export type PlaceKind = 'semester' | 'board' | 'list'
export const CLASS_COLORS = ['blue', 'teal', 'orange', 'purple', 'gold'] as const
export type ClassColor = (typeof CLASS_COLORS)[number]

export type ReminderRule =
  | { type: 'evening_before'; at: string } // 'HH:MM', home time zone
  | { type: 'before'; minutes: number } // timed tasks only
  | { type: 'at'; at: string } // 'YYYY-MM-DDTHH:MM', home time zone

export interface Row {
  id: string
  rev: number
  created_at: string
  deleted_at: string | null
}

export interface Place extends Row {
  kind: PlaceKind
  is_inbox: boolean
  name: string
  start_date: string | null
  end_date: string | null
  archived_at: string | null
  position: number
  /** null inherits the app default, [] means none */
  reminders: ReminderRule[] | null
}

export interface Section extends Row {
  place_id: string
  name: string
  color: ClassColor
  position: number
  reminders: ReminderRule[] | null
}

export interface Task extends Row {
  place_id: string
  section_id: string | null
  title: string
  notes: string
  due_date: string | null
  due_time: string | null
  due_tz: string | null
  completed_at: string | null
  position: number
  reminders: ReminderRule[] | null
}

export type Pin = { type: 'place'; id: string } | { type: 'view'; view: string }

export interface Settings extends Row {
  pins: Pin[]
  opening: Pin | null
  week_start: 0 | 1
  home_tz: string | null
  reminder_defaults: { semester: ReminderRule[]; other: ReminderRule[] }
}
