import { createClient } from '@supabase/supabase-js'
import { del, list, put } from '@vercel/blob'
import { handleSchedule } from '@vercel/schedules'
import { runBackup } from './_backup.js'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** Saves a private copy each day. Reading the database also keeps a free project from being paused. */
export const POST = handleSchedule(async () => {
  const supabase = createClient(env('VITE_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), { auth: { persistSession: false } })
  await runBackup({
    today: new Date().toISOString().slice(0, 10),
    async readTable(table, key, after, limit) {
      let query = supabase.from(table).select('*').order(key).limit(limit)
      if (after !== null) query = query.gt(key, after)
      const { data, error } = await query
      if (error) throw new Error(`${table}: ${error.message}`)
      return data
    },
    blob: {
      async put(path, body) {
        await put(path, body, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' })
      },
      // One a day, trimmed each time, stays far below one page.
      list: async (prefix) => (await list({ prefix })).blobs.map((b) => b.pathname),
      remove: (paths) => del(paths),
    },
    async ping() {
      const response = await fetch(env('HEALTHCHECK_URL'))
      if (!response.ok) throw new Error(`The watcher answered ${response.status}`)
    },
  })
})
