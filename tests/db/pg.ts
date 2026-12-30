import { readdirSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite, types } from '@electric-sql/pglite'

/** Stand-ins for what a Supabase project already has, including its generous default grants. */
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

const DIR = 'supabase/migrations'

export interface AsUser {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
}

export interface TestDb extends AsUser {
  addUser(): Promise<string>
  as(userId: string): AsUser
  /** Sets the clock that reminders go by. */
  setNow(iso: string): Promise<void>
  asRole(role: 'anon' | 'service_role'): AsUser
  close(): Promise<void>
}

export async function createTestDb(): Promise<TestDb> {
  const pg = await PGlite.create({ parsers: { [types.DATE]: (v) => v, [types.TIMESTAMPTZ]: (v) => new Date(v).toISOString() } })
  await pg.exec(SUPABASE)
  // Migrations from 0100 on need extensions that only a real project has.
  const files = readdirSync(DIR).filter((f) => f < '0100').sort()
  for (const file of files) await pg.exec(readFileSync(`${DIR}/${file}`, 'utf8'))

  const run =
    (role: string, sub: string): AsUser['query'] =>
    (sql, params) =>
      pg.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub])
        await tx.exec(`set local role ${role}`)
        return (await tx.query(sql, params)).rows as never
      })

  return {
    query: async (sql, params) => (await pg.query(sql, params)).rows as never,
    async addUser() {
      const id = randomUUID()
      await pg.query('insert into auth.users (id) values ($1)', [id])
      return id
    },
    async setNow(iso) {
      await pg.exec(`create or replace function private.memo_now() returns timestamptz language sql stable
        set search_path = '' as $$ select '${new Date(iso).toISOString()}'::timestamptz $$`)
    },
    as: (userId) => ({ query: run('authenticated', userId) }),
    asRole: (role) => ({ query: run(role, '') }),
    close: () => pg.close(),
  }
}
