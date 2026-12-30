import { useState } from 'react'
import { editSettings } from '../data/actions.ts'
import { useDb } from '../data/queries.ts'
import { deviceTz } from '../domain/dates.ts'
import type { ReminderRule, Settings } from '../domain/types.ts'
import { usePush } from '../push/usePush.ts'
import { InstallGuide } from './InstallGuide.tsx'
import { ReminderPicker } from './ReminderPicker.tsx'
import { zoneName } from './zone.ts'

export function ReminderSettings({ settings }: { settings: Settings }) {
  const db = useDb()
  const usual = (kind: 'semester' | 'other') => (rules: ReminderRule[] | null) =>
    void editSettings(db, (now) => ({ reminder_defaults: { ...now.reminder_defaults, [kind]: rules ?? [] } }))
  const home = settings.home_tz && zoneName(settings.home_tz)
  const here = zoneName(deviceTz())
  return (
    <section>
      <h2 className="group-title">Reminders</h2>
      <div className="reminder-settings">
        <ThisDevice />
        <ReminderPicker label="Tasks in classes" value={settings.reminder_defaults.semester} onChange={usual('semester')} />
        <ReminderPicker label="Other tasks" value={settings.reminder_defaults.other} onChange={usual('other')} />
        <p className="hint">A semester, class, list, or task can have its own setting.</p>
        {home && <p className="hint">Reminder times follow {home}.</p>}
        {home && home !== here && (
          <button className="quiet" onClick={() => void editSettings(db, { home_tz: deviceTz() })}>Change to {here}</button>
        )}
      </div>
    </section>
  )
}

function ThisDevice() {
  const { state, enable, sendTest } = usePush()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const run = (work: () => Promise<void>, done: string, failed: string) => async () => {
    setBusy(true)
    setMessage('')
    setProblem('')
    try {
      await work()
      setMessage(done)
    } catch {
      setProblem(`${failed} Check your connection and try again.`)
    }
    setBusy(false)
  }
  const failure = problem && <p role="alert" className="problem">{problem}</p>

  if (state === 'needs_install') return <InstallGuide />
  if (state === 'unsupported') return <p className="hint">This browser can't show reminders. Your other devices still can.</p>
  if (state === 'blocked') {
    return <p className="hint">Reminders are blocked on this device. Allow notifications for Memo in your device's or browser's settings, then come back.</p>
  }
  if (state === 'ask' || problem.startsWith("Couldn't turn on")) {
    return (
      <>
        <p className="hint">Reminders are off on this device.</p>
        <button className="primary" disabled={busy} onClick={run(enable, '', "Couldn't turn on reminders.")}>
          {busy ? 'Turning on…' : 'Turn on reminders'}
        </button>
        {failure}
      </>
    )
  }
  return (
    <>
      <p className="hint">Reminders are on for this device.</p>
      <button className="quiet" disabled={busy} onClick={run(sendTest, 'Sent. It should arrive within two minutes.', "Couldn't send a test.")}>
        Send a test reminder
      </button>
      {message && <p role="status" className="hint">{message}</p>}
      {failure}
    </>
  )
}
