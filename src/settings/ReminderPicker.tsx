import { addDays, deviceTz, todayIn } from '../domain/dates.ts'
import { describeRules } from '../domain/reminders.ts'
import type { ReminderRule } from '../domain/types.ts'
import { WhenInput } from '../task/WhenInput.tsx'
import './reminders.css'

type Rule<T extends ReminderRule['type']> = Extract<ReminderRule, { type: T }>

const HOW_LONG = [0, 5, 10, 15, 30, 60, 120, 180, 1440, 2880]

interface Props {
  label: string
  /** Null follows `inherited`. */
  value: ReminderRule[] | null
  /** What applies when there is no setting here. Left out for the usual settings, which follow nothing. */
  inherited?: { rules: ReminderRule[]; from: string }
  /** Also offers a set date and time, which only makes sense for one task. */
  exact?: boolean
  onChange: (value: ReminderRule[] | null) => void
}

export function ReminderPicker({ label, value, inherited, exact, onChange }: Props) {
  return (
    <fieldset className="reminders">
      <legend>{label}</legend>
      {value === null && inherited ? (
        <div className="inherited">
          <p>{`Uses ${inherited.from}: ${describeRules(inherited.rules)}`}</p>
          <button type="button" className="quiet" onClick={() => onChange(inherited.rules)}>Change</button>
        </div>
      ) : (
        <Rules rules={value ?? []} exact={exact} onChange={onChange} />
      )}
      {value !== null && inherited && (
        <button type="button" className="quiet" onClick={() => onChange(null)}>Use the default</button>
      )}
    </fieldset>
  )
}

function Rules({ rules, exact, onChange }: { rules: ReminderRule[]; exact?: boolean; onChange: (rules: ReminderRule[]) => void }) {
  const find = <T extends ReminderRule['type']>(type: T) => rules.find((r): r is Rule<T> => r.type === type)
  const evening = find('evening_before')
  const before = find('before')
  const at = find('at')
  const without = (type: ReminderRule['type']) => rules.filter((r) => r.type !== type)
  const set = (rule: ReminderRule) =>
    onChange(rules.some((r) => r.type === rule.type) ? rules.map((r) => (r.type === rule.type ? rule : r)) : [...rules, rule])
  const toggle = (rule: ReminderRule) => (on: boolean) => (on ? set(rule) : onChange(without(rule.type)))
  const options = before && !HOW_LONG.includes(before.minutes) ? [...HOW_LONG, before.minutes].sort((a, b) => a - b) : HOW_LONG

  return (
    <div className="rules">
      <Row label="The evening before" on={!!evening} toggle={toggle({ type: 'evening_before', at: '18:00' })}>
        {evening && (
          <WhenInput bare type="time" label="Time the evening before" value={evening.at} onChange={(time) => set({ type: 'evening_before', at: time })} />
        )}
      </Row>
      <Row label="Before it's due, if it has a time" on={!!before} toggle={toggle({ type: 'before', minutes: 60 })}>
        {before && (
          <select aria-label="How long before" value={before.minutes} onChange={(e) => set({ type: 'before', minutes: Number(e.target.value) })}>
            {options.map((minutes) => <option key={minutes} value={minutes}>{describeRules([{ type: 'before', minutes }])}</option>)}
          </select>
        )}
      </Row>
      {(exact || at) && (
        <Row label="At a date and time" on={!!at} toggle={toggle({ type: 'at', at: `${addDays(todayIn(new Date(), deviceTz()), 1)}T09:00` })}>
          {at && (
            <WhenInput bare type="datetime-local" label="Reminder date and time" value={at.at} onChange={(when) => set({ type: 'at', at: when })} />
          )}
        </Row>
      )}
      {rules.length === 0 && <p className="hint">No reminders.</p>}
    </div>
  )
}

function Row({ label, on, toggle, children }: { label: string; on: boolean; toggle: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <div className="rule">
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} />
        <span>{label}</span>
      </label>
      {children}
    </div>
  )
}
