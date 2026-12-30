import { SignOut } from '../auth/SignOut.tsx'
import { editSettings } from '../data/actions.ts'
import { useDb, useSettings } from '../data/queries.ts'
import { Page } from '../shell/Page.tsx'
import { PinsEditor } from './PinsEditor.tsx'
import { ReminderSettings } from './ReminderSettings.tsx'
import './settings.css'

export function Settings() {
  const db = useDb()
  const settings = useSettings()
  if (!settings) return null
  return (
    <Page title="Settings">
      <div className="page-body settings">
        <PinsEditor />
        <ReminderSettings settings={settings} />
        <section>
          <h2 className="group-title">Calendar</h2>
          <label className="field">
            <span>Weeks start on</span>
            <select
              value={settings.week_start}
              onChange={(e) => void editSettings(db, { week_start: e.target.value === '0' ? 0 : 1 })}
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </label>
        </section>
        <section>
          <h2 className="group-title">Account</h2>
          <SignOut />
        </section>
      </div>
    </Page>
  )
}
