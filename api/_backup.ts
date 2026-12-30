/** Tasks and everything needed to read them again, with the column that tells rows apart. */
const KEYS = {
  // Rows come after what they belong to, so reading in this order can't catch a task
  // without its list, even while someone is adding both.
  task_history: 'id',
  tasks: 'id',
  sections: 'id',
  places: 'id',
  settings: 'id',
  owner_revs: 'owner',
} as const

export type BackupTable = keyof typeof KEYS
type Row = Record<string, unknown>

export const TABLES = Object.keys(KEYS) as BackupTable[]

export interface Backup {
  version: 1
  taken_at: string
  tables: Record<BackupTable, Row[]>
}

export interface BackupJob {
  /** Rows whose `key` comes after `after`, in order. */
  readTable(table: BackupTable, key: string, after: unknown, limit: number): Promise<Row[]>
  blob: {
    put(path: string, body: string): Promise<void>
    list(prefix: string): Promise<string[]>
    remove(paths: string[]): Promise<void>
  }
  /** Tells the watcher that today went well. It emails the owner when this stops. */
  ping(): Promise<void>
  today: string
}

const PAGE = 1000
const KEEP = 30

export async function runBackup({ readTable, blob, ping, today }: BackupJob): Promise<void> {
  const taken_at = new Date().toISOString()
  const tables = {} as Backup['tables']
  for (const table of TABLES) {
    const key = KEYS[table]
    const rows: Row[] = []
    for (;;) {
      const page = await readTable(table, key, rows.length ? rows.at(-1)![key] : null, PAGE)
      rows.push(...page)
      if (page.length < PAGE) break
    }
    tables[table] = rows
  }
  await blob.put(`backups/${today}.json`, JSON.stringify({ version: 1, taken_at, tables } satisfies Backup))

  const old = (await blob.list('backups/')).filter((path) => /^backups\/\d{4}-\d\d-\d\d\.json$/.test(path)).sort().slice(0, -KEEP)
  if (old.length) await blob.remove(old)
  await ping()
}
