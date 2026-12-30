// npm run restore -- backup.json
// Needs DATABASE_URL, the connection string from the new project's dashboard.
import { readFileSync } from 'node:fs'
import postgres from 'postgres'
import { restore, type Query } from './_restore.ts'

const [file] = process.argv.slice(2)
const url = process.env.DATABASE_URL
if (!file || !url) {
  console.error('Usage: DATABASE_URL=... npm run restore -- backup.json')
  process.exit(1)
}
const backup = JSON.parse(readFileSync(file, 'utf8'))
const sql = postgres(url, { max: 1 })
try {
  await sql.begin((tx) => restore(((text, params) => tx.unsafe(text, params as never)) as Query, backup))
  console.log(`Restored ${backup.tables.tasks.length} tasks from ${backup.taken_at}. Sign out and in again on each device.`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
await sql.end()
