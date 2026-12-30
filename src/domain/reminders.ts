import { formatDay, formatTime } from './dates.ts'
import type { Place, ReminderRule, Section, Settings, Task } from './types.ts'

export interface Effective {
  rules: ReminderRule[]
  /** Whose setting this is. */
  from: 'task' | 'class' | 'list' | 'app'
}

/** The closest setting wins. The server decides the same way in refresh_reminders. */
export function effectiveReminders(
  task: Pick<Task, 'reminders'> | null,
  section: Pick<Section, 'reminders'> | null,
  place: Pick<Place, 'kind' | 'reminders'> | null,
  settings: Pick<Settings, 'reminder_defaults'>,
): Effective {
  if (task?.reminders) return { rules: task.reminders, from: 'task' }
  if (section?.reminders) return { rules: section.reminders, from: 'class' }
  if (place?.reminders) return { rules: place.reminders, from: 'list' }
  return { rules: settings.reminder_defaults[place?.kind === 'semester' ? 'semester' : 'other'], from: 'app' }
}

function describe(rule: ReminderRule): string {
  if (rule.type === 'evening_before') return `${formatTime(rule.at)} the evening before`
  if (rule.type === 'at') {
    const [date, time] = rule.at.split('T')
    return `${formatDay(date, '0001-01-01')}, ${formatTime(time)}`
  }
  const { minutes } = rule
  if (minutes === 0) return 'When it\'s due'
  const [n, unit] = minutes % 1440 === 0 ? [minutes / 1440, 'day'] : minutes % 60 === 0 ? [minutes / 60, 'hour'] : [minutes, 'minute']
  return `${n} ${unit}${n === 1 ? '' : 's'} before`
}

export function describeRules(rules: ReminderRule[]): string {
  if (!rules.length) return 'None'
  return rules.map((rule, i) => (i ? describe(rule).replace(/^W/, 'w') : describe(rule))).join(', and ')
}
