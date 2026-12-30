# Memo Stage 1: Semester Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web app, installable on an iPhone's Home Screen, that opens on the current semester's board, works offline, syncs between devices, and sends reminders.

**Architecture:** A static React app reads and writes only its own IndexedDB copy. Every change is also queued as an "op"; a sync engine pushes ops to one Postgres function (`apply_ops`) and pulls rows newer than its cursor. Postgres works out reminder times, and an edge function called every minute sends them as web push.

**Tech Stack:** React 19, TypeScript, Vite 8, react-router 8, Dexie 4, chrono-node 2, vite-plugin-pwa 2, Supabase (Postgres, Auth, Realtime, Edge Functions, pg_cron, pg_net), Vercel (static hosting, one scheduled function, private Blob). Tests: Vitest 5, Testing Library, fake-indexeddb, PGlite, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-memo-design.md`

## Global Constraints

- The repository is public. No keys, personal data, or real task or class names. Sample classes in tests: "Biology 101", "World History", "Studio Art".
- Runs free for one person: Supabase Free, Vercel Hobby.
- Any pinned list, board, or view is one tap away from every main screen.
- The UI never waits for the network and never writes to the server except through the outbox.
- Every table has an owner and row-level security. Clients never write tables directly; only `apply_ops` does.
- Row IDs are UUIDs made on the device (`crypto.randomUUID()`).
- Dates without a time are plain `YYYY-MM-DD` strings. Never build a `Date` from one with `new Date('YYYY-MM-DD')` (that is UTC midnight).
- Weeks start on Monday by default. Evening reminders default to `18:00`. Home time zone defaults to the device's.
- Look: ground `#f3f4f6`, cards `#ffffff`, text `#191b20`, secondary text `#666a75`, accent `#3b5bea`, done `#a9adb8`. Class colors with tints: blue `#3b5bea`/`#e3e8fd`, teal `#0a7a72`/`#d9f0ed`, orange `#b4480b`/`#fbe6d9`, purple `#8b3a9b`/`#f3e2f6`, gold `#86600a`/`#f6ebcf`. System font stack, no web fonts. Light mode only in this stage, all colors as CSS variables so stage 2 can add dark.
- Every swipe or drag has a tap alternative. Tap targets are at least 44 px. Respect `prefers-reduced-motion`.
- Wording: plain, sentence case, no jargon. Say "Saved on this device" rather than "queued".
- Not in this stage: microphone button (stage 3), Today, Calendar, search, Trash screen, repeats, checklists, ordinary boards, dark mode, export, import (stage 2). Do not show disabled placeholders for them.

## Review Focus

1. A device's clock or sign-in token is stale after days offline: Memo still opens on local data and keeps queued changes. (Task 7)
2. The app stays open past midnight: "This week" and "Overdue" regroup without a reload. (Task 10)
3. A title contains a word that looks like a date ("SAT prep", "Quiz 1/28"): the person sees what was picked up and can turn it off, leaving the title whole. (Tasks 3 and 11)
4. Two tabs are open at once: ops are pushed once and both tabs show the change. (Task 6)
5. A list or class is deleted on one device while another adds a task to it offline: the task and its list both come back. (Task 4)

## File Structure

```
src/
  main.tsx, App.tsx            entry, routes, account gate
  styles/tokens.css, base.css
  domain/                      pure functions, no React, no storage
    types.ts  dates.ts  grouping.ts  quickAdd.ts  reminders.ts
  data/
    db.ts                      Dexie schema, one database per account
    mutate.ts                  local write plus outbox op
    actions.ts                 named changes the UI calls
    queries.ts                 live-query hooks
    backend.ts                 Backend interface
    supabaseBackend.ts  testBackend.ts
    sync.ts                    push, pull, rebase
  auth/session.ts, SignIn.tsx
  shell/                       BottomBar, Sidebar, AllPlaces, SyncStatus, UndoToast
  places/                      SemesterForm, ListForm, ArchivePrompt
  board/                       SemesterPager, ClassColumn, ByDate, DesktopColumns, ListView, TaskCard
  task/                        QuickAdd, TaskSheet
  settings/                    Settings, PinsEditor, ReminderSettings, InstallGuide
  push/register.ts
  sw.ts                        service worker: precache and push
supabase/
  migrations/0001_schema.sql  0002_sync.sql  0003_reminders.sql  0100_cron.sql
  functions/send-reminders/index.ts, send.ts
api/daily.ts                   keep-alive and backup
scripts/restore.ts
tests/db/pg.ts                 PGlite harness with stand-ins for Supabase's auth schema and roles
e2e/server.ts, *.spec.ts
```

`0100_cron.sql` uses extensions PGlite lacks, so the harness skips files numbered 0100 and above. Later stages use 0004 to 0099.

---

### Task 1: App shell that installs and opens offline

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/sw.ts`, `src/styles/tokens.css`, `src/styles/base.css`, `public/icons/*`, `.github/workflows/test.yml`, `.env.example`
- Test: `src/App.test.tsx`, `e2e/offline.spec.ts`

**Interfaces:**
- Produces: scripts `dev`, `build`, `typecheck`, `test` (Vitest), `e2e` (Playwright against `vite preview` built with `--mode test`); CSS variables `--ground --card --text --text-2 --accent --done` and `--class-blue`, `--class-blue-tint` and so on.

- [ ] **Step 1:** Scaffold with the versions in Tech Stack, TypeScript `strict`. PWA uses `strategies: 'injectManifest'`, `registerType: 'autoUpdate'`, manifest name "Memo", `display: 'standalone'`, theme `#f3f4f6`, 192 and 512 px icons plus a 180 px `apple-touch-icon`. The icon is a plain original mark (a white check on the accent), nothing resembling TickTick's.
- [ ] **Step 2:** Write the tests: `App.test.tsx` asserts a heading "Memo" renders. `offline.spec.ts` loads `/`, waits for the service worker to control the page, calls `context.setOffline(true)`, reloads, and expects the same heading.
- [ ] **Step 3:** Run `npm test` and `npm run e2e -- --trace off`. Expected: the offline test fails until `sw.ts` precaches the build and serves `index.html` for navigations. Implement, then expect PASS.
- [ ] **Step 4:** `test.yml` runs typecheck, test, and e2e on push. `.env.example` lists `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY` with empty values; `.env*` is ignored except the example.
- [ ] **Step 5:** Commit `add installable app shell`.

### Task 2: Types, dates, and grouping

**Files:**
- Create: `src/domain/types.ts`, `src/domain/dates.ts`, `src/domain/grouping.ts`
- Test: `src/domain/dates.test.ts`, `src/domain/grouping.test.ts`

**Interfaces:**
- Produces, in `types.ts` (field names match the database columns exactly, so rows pass through unchanged):

```ts
export type PlaceKind = 'semester' | 'board' | 'list'
export type ClassColor = 'blue' | 'teal' | 'orange' | 'purple' | 'gold'
export type ReminderRule =
  | { type: 'evening_before'; at: string }      // 'HH:MM', home time zone
  | { type: 'before'; minutes: number }         // timed tasks only
  | { type: 'at'; at: string }                  // 'YYYY-MM-DDTHH:MM', home time zone
export interface Row { id: string; rev: number; created_at: string; deleted_at: string | null }
export interface Place extends Row { kind: PlaceKind; is_inbox: boolean; name: string
  start_date: string | null; end_date: string | null; archived_at: string | null
  position: number; reminders: ReminderRule[] | null }           // null = inherit, [] = none
export interface Section extends Row { place_id: string; name: string; color: ClassColor
  position: number; reminders: ReminderRule[] | null }
export interface Task extends Row { place_id: string; section_id: string | null
  title: string; notes: string; due_date: string | null; due_time: string | null; due_tz: string | null
  completed_at: string | null; position: number; reminders: ReminderRule[] | null }
export type Pin = { type: 'place'; id: string } | { type: 'view'; view: string }
export interface Settings extends Row { pins: Pin[]; opening: Pin | null; week_start: 0 | 1
  home_tz: string | null; reminder_defaults: { semester: ReminderRule[]; other: ReminderRule[] } }
```

- Produces, in `dates.ts`: `todayIn(now: Date, tz: string): string`; `addDays(date: string, n: number): string`; `endOfWeek(date: string, weekStart: 0 | 1): string`; `dueInstant(t: Pick<Task,'due_date'|'due_time'|'due_tz'>): Date | null` (null without a time); `formatDue(t, today: string): string` giving "Today", "Tomorrow", "Yesterday", "Fri, Jan 29", or "Jan 29, 2028" for another year. Times show as stored, never converted.
- Produces, in `grouping.ts`: `type GroupName = 'overdue' | 'week' | 'later' | 'none' | 'done'`; `groupTasks(tasks: Task[], now: Date, tz: string, weekStart: 0 | 1): { name: GroupName; tasks: Task[] }[]` (empty groups omitted, in that order); `groupByDay(tasks, now, tz): { day: string | 'overdue' | 'none'; tasks: Task[] }[]` (open tasks only); `compareTasks(a, b)`.

- [ ] **Step 1: Write the failing tests.** Fixed `now = 2027-01-20T15:00:00Z` (a Wednesday), tz `America/New_York`.

```ts
expect(todayIn(new Date('2027-01-21T03:00:00Z'), 'America/New_York')).toBe('2027-01-20')
expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
expect(addDays('2027-03-13', 1)).toBe('2027-03-14')           // clocks change on the 14th
expect(endOfWeek('2027-01-20', 1)).toBe('2027-01-24')
expect(endOfWeek('2027-01-24', 1)).toBe('2027-01-24')          // a Sunday
expect(endOfWeek('2027-01-20', 0)).toBe('2027-01-23')
expect(dueInstant({due_date:'2027-03-14',due_time:'17:00',due_tz:'America/New_York'})!.toISOString()).toBe('2027-03-14T21:00:00.000Z')
```

Grouping cases: due yesterday → overdue; due today with no time → week; due today at 09:00 (already past) → overdue; due today at 17:00 → week; due Jan 24 → week; Jan 25 → later; no date → none; completed and overdue → done only. Order: date, then timed before untimed on the same day, then time, then `created_at`, then `id`. The done group is newest `completed_at` first.

- [ ] **Step 2:** Run `npm test src/domain`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement with `Intl.DateTimeFormat` for zones and integer date arithmetic through `Date.UTC`; no date library.
- [ ] **Step 4:** Run again. Expected: PASS. Also run with `TZ=Pacific/Auckland npm test src/domain`. Expected: PASS.
- [ ] **Step 5:** Commit `add task types, dates, and grouping`.

### Task 3: Reading dates out of typed text

**Files:**
- Create: `src/domain/quickAdd.ts`
- Test: `src/domain/quickAdd.test.ts`

**Interfaces:**
- Produces: `parseQuickAdd(text: string, now: Date): { title: string; due_date: string | null; due_time: string | null; matched: string | null }`; `splitLines(text: string): string[]` (trimmed, blanks dropped, leading `-`, `*`, `•`, or `1.` removed). `now` is read in the device's zone.

- [ ] **Step 1: Write the failing tests** (`now` is Wednesday 2027-01-20 10:00 local):

| Text | title | date | time |
| --- | --- | --- | --- |
| `Quiz 2 Fri 5pm` | Quiz 2 | 2027-01-22 | 17:00 |
| `Exam 1/28 11:59pm` | Exam | 2027-01-28 | 23:59 |
| `Essay due Jan 30` | Essay | 2027-01-30 | null |
| `Problem set tonight` | Problem set | 2027-01-20 | null |
| `Meet at 5` | Meet | 2027-01-20 | 17:00 |
| `Meet at 9` | Meet | 2027-01-21 | 09:00 |
| `Study in 2 hours` | Study | 2027-01-20 | 12:00 |
| `Read pages 3-5` | unchanged | null | null |
| `March through chapter 2` | unchanged | null | null |
| `Watch the sun video` | unchanged | null | null |
| `SAT prep` | unchanged | null | null |
| `Friday` | Friday | null | null |

- [ ] **Step 2:** Run `npm test quickAdd`. Expected: FAIL.
- [ ] **Step 3:** Implement on `chrono.parse(text, now, { forwardDate: true })` with these rules, in order. Use the last result. Reject it if it is certain only of a month. Reject a lone `sat` or `sun` unless it ends the text, follows "on", "by", "due", "this", or "next", or carries a time. Set a time only when the hour is certain and the person typed one ("tonight" sets none). With no am or pm, hours 1 to 7 mean afternoon; if the result has passed today and no day was given, use tomorrow. Remove the match and any "due", "by", or "on" directly before it. If the title would be empty, return the text untouched with no date.
- [ ] **Step 4:** Run again. Expected: PASS. Commit `read dates from typed tasks`.

### Task 4: Database, private to each person

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `supabase/migrations/0002_sync.sql`, `tests/db/pg.ts`
- Test: `tests/db/privacy.test.ts`, `tests/db/applyOps.test.ts`

**Interfaces:**
- Produces, SQL: tables `places`, `sections`, `tasks`, `settings` with the Task 2 columns plus `owner uuid` and `seen jsonb` (device ID to the last rev that device wrote); `settings.id` equals the owner. Also `applied_ops(owner, op_id, result, at)`, `task_history(id, owner, task_id, field, old_value jsonb, new_value jsonb, op_id, at)`, `owner_revs(owner primary key, rev bigint)`. Creating an auth user creates an `owner_revs` row, an Inbox (`kind 'list'`, `is_inbox true`, name "Inbox"), and settings (Inbox pinned and opening; `reminder_defaults` = `{"semester":[{"type":"evening_before","at":"18:00"},{"type":"before","minutes":60}],"other":[]}`, `home_tz` null). The app sets `home_tz` from the device the first time it finds null; the server treats null as UTC.
- Produces, SQL functions callable by `authenticated`: `apply_ops(p_device uuid, p_ops jsonb) returns jsonb` and `pull_since(p_rev bigint) returns jsonb` giving `{ rev, places, sections, tasks, settings }`, deleted rows included, `owner` and `seen` left out.
- Produces, op shape and results (also exported from `src/data/backend.ts` in Task 5):

```ts
export type TableName = 'places' | 'sections' | 'tasks' | 'settings'
export interface Op { id: string; table: TableName; row_id: string
  patch: Record<string, unknown>; base_rev: number; at: string }
export interface OpResult { id: string; status: 'ok' | 'kept' | 'refused'; reason?: string }
```

- Produces, test harness: `createTestDb(): Promise<TestDb>` with `db.addUser(): Promise<string>` and `db.as(userId).query(sql, params)`. It defines roles `anon`, `authenticated`, `service_role`, `auth.users`, and `auth.uid()` reading `request.jwt.claim.sub`, then runs every migration numbered below 0100.

- [ ] **Step 1: Write the failing privacy tests.** As user B: selecting from every table returns none of A's rows; `insert`, `update`, and `delete` on every table raise "permission denied"; `apply_ops` against A's task ID returns `refused` and A's row is unchanged; a task placed in A's list is `refused`. As `anon`: both functions raise "permission denied". A loop over `pg_tables` asserts row-level security is on for every table in `public`, so later tables can't be missed.
- [ ] **Step 2: Write the failing sync tests**, each named for the rule:
  - `same op twice changes nothing the second time` (same result returned, rev unchanged)
  - `different fields from two devices both stay` (title from one, due date from the other)
  - `same field: last to reach the server wins, and the replaced value is in task_history`
  - `editing beats an unseen delete` in both orders: a delete with a stale `base_rev` returns `kept` and the task stays; an edit arriving after a delete clears `deleted_at`
  - `a device can delete what it just edited` (edit then delete in one batch from the same device, same `base_rev`, ends deleted)
  - `a new task in a deleted list brings back the list and its class`
  - `deleting a list that holds a task this device never saw returns kept, and the list stays`
  - `a kept or refused op makes pull_since return that row again`
  - `one bad op does not block the rest` (an op with color "pink" is `refused` with a reason; its neighbors are `ok`)
  - `unknown fields, owner, rev, and seen in a patch are refused`
  - `the Inbox cannot be deleted or archived`
  - `rev only goes up, and pull_since(n) returns exactly the rows changed after n`
- [ ] **Step 3:** Run `npm test tests/db`. Expected: FAIL.
- [ ] **Step 4:** Implement. Checks on columns enforce kinds, colors, non-empty titles up to 500 characters, and 1 to 5 pins. A trigger checks that a section belongs to its task's place. `apply_ops` is `security definer`, sets `search_path = ''`, uses `auth.uid()` only, and accepts at most 500 ops. Its core:

```
lock this owner's owner_revs row for update      -- so revs commit in order and no pull skips one
for each op, inside its own begin/exception block:
  if applied_ops has it: return the stored result
  refuse any field not on that table's allowed list
  load the row; if missing, insert it from the patch; if owned by someone else, refuse
  conflict = any OTHER device in row.seen has rev > op.base_rev
  if the patch sets deleted_at, and there is a conflict or the row is a place or
    section that still holds a live task: result is 'kept', fields untouched
  if the row is deleted and the patch doesn't set deleted_at: also clear deleted_at
  for tasks, write a task_history row for each field whose value changes
  update the fields; rev = next rev; seen[p_device] = rev
  if a task is live after its op (kept included), clear deleted_at (with new revs) on its place and section
  if the result is 'kept' or 'refused' and the row is this owner's: give it a new rev,
    so the next pull hands the server's version back to the device that sent it
  store the result in applied_ops
```

- [ ] **Step 5:** Run again. Expected: PASS. Commit `add private task storage and conflict rules`.

### Task 5: The copy on the device

**Files:**
- Create: `src/data/db.ts`, `src/data/backend.ts`, `src/data/mutate.ts`, `src/data/actions.ts`, `src/data/queries.ts`
- Test: `src/data/actions.test.ts`

**Interfaces:**
- Consumes: Task 2 types; Task 4 `Op`, `OpResult`.
- Produces:
  - `openDb(userId: string): MemoDb`, database name `memo-<userId>`, tables `places`, `sections`, `tasks`, `settings`, `ops` (ordered by `seq`), `refused` (op plus reason), `meta` (`cursor`, `deviceId`).
  - `interface Backend { push(device: string, ops: Op[]): Promise<OpResult[]>; pull(rev: number): Promise<PullResult>; onRemoteChange(cb: () => void): () => void }`
  - `mutate(db, table, rowId, patch): Promise<void>` writes the row and its op in one Dexie transaction.
  - `actions.ts`, each returning `Promise<Undo>` where `type Undo = () => Promise<void>`, except the add functions, which return the new ID: `addTask(db, {title, place_id, section_id?, due_date?, due_time?, notes?})`, `addTasks(db, items[])`, `editTask(db, id, patch)`, `setDone(db, id, done)`, `deleteTask(db, id)`, `moveTask(db, id, {place_id, section_id})`, `addPlace`, `editPlace`, `archivePlace`, `restorePlace`, `deletePlace`, `addSection`, `editSection`, `reorderSections(db, ids)`, `deleteSection`, `editSettings(db, patch)`.
  - Hooks: `usePlaces()`, `useSections(placeId)`, `useTasks(placeId)`, `useTask(id)`, `useSettings()`. All leave out deleted rows.

- [ ] **Step 1: Write the failing tests** with fake-indexeddb: `addTask` leaves one task and one op; a mutation that throws midway leaves neither; `deleteTask` then its undo leaves the task live with `deleted_at` null; `deletePlace` on a list with 3 tasks marks the list and all 3, with the list's op queued last, and undo restores all 4 with the list's op first; `deletePlace` on the Inbox throws; `setDone` sets `completed_at` to an ISO time and undo clears it; `editTask` changing the due date always writes `due_date`, `due_time`, and `due_tz` together; `moveTask` always writes `place_id` and `section_id` together.
- [ ] **Step 2:** Run `npm test src/data`. Expected: FAIL. Implement. Expected: PASS.
- [ ] **Step 3:** Commit `store tasks on the device`.

### Task 6: Syncing

**Files:**
- Create: `src/data/sync.ts`, `src/data/testBackend.ts`
- Test: `src/data/sync.test.ts`

**Interfaces:**
- Consumes: `MemoDb`, `Backend`; `createTestDb` from Task 4.
- Produces: `createSync(db, backend): { start(): void; stop(): void; now(): Promise<void>; status: Observable<SyncStatus> }`, `type SyncStatus = { state: 'idle' | 'syncing' | 'offline' | 'signed_out' | 'error'; waiting: number; refused: number }`; `pgBackend(testDb, userId): Backend` for tests.

- [ ] **Step 1: Write the failing tests**, two `MemoDb`s against one PGlite database:
  - `both devices end identical after conflicting offline edits`, run over 200 seeded random sequences of add, edit, move, finish, and delete on two devices with syncs at random points. After both sync twice: same rows on both; every task that was edited after a delete the editor hadn't seen is live; no op is left waiting.
  - `an edit made while a push is in flight is not overwritten by the pull`
  - `a lost reply is safe`: the backend applies the ops, then throws; the next sync leaves one copy.
  - `a refused change moves to refused, the rest go through, and the row returns to the server's version` (a refused new row, which the server never stored, is removed locally and kept in `refused`)
  - `two tabs push once` (two sync instances on one database, `navigator.locks` stubbed with a real mutex)
  - `1,200 waiting ops go in batches of 200`
- [ ] **Step 2:** Run `npm test sync`. Expected: FAIL.
- [ ] **Step 3:** Implement. Under Web Lock `memo-sync`: push waiting ops in order, delete each from the outbox once answered, then pull from the cursor. In one transaction, write pulled rows, reapply any ops still waiting on top of them, and save the cursor. Triggers: start, a new local op (300 ms debounce), `online`, `visibilitychange` to visible, `onRemoteChange`. On failure retry after 2, 4, 8 seconds, up to 5 minutes. A 401 sets `signed_out` and keeps every op.
- [ ] **Step 4:** Run again. Expected: PASS. Commit `sync devices without losing edits`.

### Task 7: Signing in

**Files:**
- Create: `src/auth/session.ts`, `src/auth/SignIn.tsx`, `src/data/supabaseBackend.ts`, `src/shell/SyncStatus.tsx`
- Modify: `src/App.tsx`
- Test: `src/auth/session.test.tsx`

**Interfaces:**
- Produces: `useAccount(): { userId: string | null; signIn(email, password); requestReset(email); setPassword(password); signOut() }`; `supabaseBackend(client): Backend` calling the two functions through `rpc` and listening to Realtime changes on `owner_revs` (add that table to the `supabase_realtime` publication in `0100_cron.sql`, with a select policy for its owner in `0001`). In test mode, `App` uses an HTTP version of `testBackend` with a fixed account.

- [ ] **Step 1: Write the failing tests:** a stored account opens the app with the network failing and the token expired, showing local tasks and "Sign in again to sync"; the account changes only through `signIn` or `signOut`, never through a failed refresh; `signOut` with 2 unsynced changes asks "2 changes haven't synced yet. Sign out and lose them?"; confirming deletes the local database; signing in as a second account shows none of the first's tasks; a wrong password shows "That email and password don't match."
- [ ] **Step 2:** Implement. Keep the last account's ID in `localStorage` as `memo.account`, and gate the UI on that. There is no sign-up screen. Call `navigator.storage.persist()` after sign-in. `SyncStatus` shows nothing when idle, "Offline. Changes are saved on this device." when offline, and a list of refused changes with "Try again" and "Discard".
- [ ] **Step 3:** Run `npm test src/auth`. Expected: PASS. Commit `add sign-in that survives being offline`.

### Task 8: Getting around

**Files:**
- Create: `src/shell/BottomBar.tsx`, `src/shell/Sidebar.tsx`, `src/shell/AllPlaces.tsx`, `src/shell/UndoToast.tsx`, `src/settings/Settings.tsx`, `src/settings/PinsEditor.tsx`
- Modify: `src/App.tsx`
- Test: `src/shell/shell.test.tsx`

**Interfaces:**
- Produces: routes `/` (redirects to the opening place), `/p/:placeId`, `/all`, `/settings`; `resolvePins(settings, places): { pin: Pin; label: string; href: string }[]`, which drops pins whose place is deleted or archived and views this version doesn't know, without changing the stored setting; `useToast(): { showUndo(message: string, undo: Undo): void }`, visible for 6 seconds.

- [ ] **Step 1: Write the failing tests:** every main route shows all resolved pins as links; the pinned semester is one click from `/settings`; `/` goes to `opening`, or to the Inbox if that place is gone; a sixth pin can't be added and the last can't be removed; an unknown `{type:'view',view:'today'}` pin doesn't show and is still in settings afterward; at 1024 px the sidebar shows pins first, then the other places; changing the week start in Settings to Sunday regroups the board.
- [ ] **Step 2:** Implement. The bar floats 22 px from the bottom plus `env(safe-area-inset-bottom)`, with the add button to its right. Below 768 px it is a bar, otherwise a sidebar. `PinsEditor` adds, removes, reorders (drag, plus Move up and Move down buttons), and marks "Opens here". The menu button leads to `/all`: unpinned lists and semesters, archived ones under a closed heading, "New semester", "New list", and Settings.
- [ ] **Step 3:** Run `npm test src/shell`. Expected: PASS. Commit `add pins, sidebar, and opening place`.

### Task 9: Semesters, classes, and lists

**Files:**
- Create: `src/places/SemesterForm.tsx`, `src/places/ListForm.tsx`, `src/places/ArchivePrompt.tsx`
- Test: `src/places/places.test.tsx`

**Interfaces:**
- Consumes: Task 5 actions, Task 8 toast.
- Produces: routes `/new/semester`, `/new/list`, `/p/:placeId/edit`; `archiveCandidate(places, today, snoozed): Place | null`.

- [ ] **Step 1: Write the failing tests:** a semester with a name, dates, and at least one class can be saved, and one with its end before its start can't ("The end date is before the start date."); a new class takes the first unused color, then repeats; "Pin it and open Memo here" is on by default and does both; if five pins exist, saving asks which one to replace; classes can be renamed, recolored, reordered, and deleted, and deleting one with tasks says how many go with it and offers undo; the day after `end_date` the prompt offers "Archive" and "Not now" and never archives by itself; accepting with a newer semester present offers to move the pin and opening place to it; an archived semester restores from `/all`.
- [ ] **Step 2:** Implement. "Not now" is remembered on that device for 14 days. Reminder settings for a class or list come in Task 15.
- [ ] **Step 3:** Run `npm test src/places`. Expected: PASS. Commit `add semesters, classes, and lists`.

### Task 10: The board on a phone

**Files:**
- Create: `src/board/SemesterPager.tsx`, `src/board/ClassColumn.tsx`, `src/board/TaskCard.tsx`, `src/board/ListView.tsx`, `src/domain/useNow.ts`
- Test: `src/board/board.test.tsx`, `e2e/board.spec.ts`

**Interfaces:**
- Consumes: `groupTasks`, `formatDue`, Task 5 hooks.
- Produces: `<TaskCard task color showClass? />`; `useNow(): Date`, which updates at each local midnight, at the next timed due moment, and when the app becomes visible; `/p/:placeId?class=<sectionId>`, with the last class remembered per semester on the device.

- [ ] **Step 1: Write the failing tests.** Component: groups are titled "Overdue", "This week", "Later", "No date", and "Completed 3"; Completed starts closed; an empty class says "Nothing due in Biology 101." with an "Add a task" button; ticking a card moves it to Completed and shows undo; with fake timers, crossing midnight moves a task due that day into Overdue without a reload. Playwright at 390 × 844 with touch: swiping left shows the next class and selects its pill; tapping a pill scrolls to that class; the vertical position of each class is kept; arrow keys move between pills.
- [ ] **Step 2:** Implement the pager with CSS scroll snapping (`scroll-snap-type: x mandatory`, one full-width section per class, `scroll-snap-stop: always`); no gesture library. Pills use the class's color on its tint when selected. Cards are white with the class color on the check control, and the due date in red text only when overdue. Render only the current class and its neighbors in full. `ListView` is `ClassColumn` for a plain list.
- [ ] **Step 3:** Run `npm test src/board` and `npm run e2e -- board --trace off`. Expected: PASS. Screenshot and compare with the mockups. Commit `add swipeable semester board`.

### Task 11: Adding and editing tasks

**Files:**
- Create: `src/task/QuickAdd.tsx`, `src/task/TaskSheet.tsx`
- Test: `src/task/task.test.tsx`

**Interfaces:**
- Consumes: `parseQuickAdd`, `splitLines`, Task 5 actions.
- Produces: `openQuickAdd({ place_id, section_id })`; route `/task/:id`, a sheet on a phone and a side panel on a computer.

- [ ] **Step 1: Write the failing tests:** typing `Quiz 2 Fri 5pm` on the Biology 101 page shows a chip "Fri, Jan 22, 5:00 PM" and saves title "Quiz 2" there; dismissing the chip saves the whole text with no date; the place and class can be changed before saving; pasting 3 lines offers "Make 3 tasks" and "Keep as one", each line's date read separately; on `/all` and `/settings` it saves to the Inbox; it works with the network off; after saving, the field clears and stays open for the next; in the sheet, title and notes save 500 ms after typing stops and when the sheet closes; clearing the title restores the old one; links in notes open in a new tab with `rel="noopener noreferrer"`, only for `http` and `https`; Delete closes the sheet and shows undo.
- [ ] **Step 2:** Implement. Use the native date and time inputs. Render notes as text with links found by a pattern, never as HTML.
- [ ] **Step 3:** Run `npm test src/task`. Expected: PASS. Commit `add quick add and task details`.

### Task 12: By due date, and columns on a computer

**Files:**
- Create: `src/board/ByDate.tsx`, `src/board/DesktopColumns.tsx`
- Test: `src/board/wide.test.tsx`, `e2e/desktop.spec.ts`

**Interfaces:**
- Consumes: `groupByDay`, `moveTask`, `TaskCard`.

- [ ] **Step 1: Write the failing tests:** a top-corner button named "Show by due date" mixes all classes under day headings, each card showing its class, and becomes "Show by class"; the choice is remembered per semester on that device. Playwright at 1280 × 800: classes are side by side; dragging a card to another column changes its class and shows undo; from the keyboard, a card's "Move to…" menu does the same; dropping outside a column changes nothing; six classes scroll sideways within the board and the page doesn't.
- [ ] **Step 2:** Implement with pointer events and no drag library: a 6 px threshold before a drag starts, Escape cancels.
- [ ] **Step 3:** Run both. Expected: PASS. Commit `add due date view and class columns`.

### Task 13: Working out reminder times

**Files:**
- Create: `supabase/migrations/0003_reminders.sql`, `src/domain/reminders.ts`
- Test: `tests/db/reminders.test.ts`, `src/domain/reminders.test.ts`

**Interfaces:**
- Produces, SQL: `devices(id, owner, endpoint unique, p256dh, auth, user_agent, created_at)`; `reminders(id, owner, task_id, fire_at timestamptz, status 'pending'|'sent'|'skipped'|'failed', attempts, next_try, unique (task_id, fire_at))`; `deliveries(reminder_id, device_id, sent_at)`; `refresh_reminders(p_task uuid, p_since timestamptz)`, called by `apply_ops` for every task an op touches and for every open task under a place, section, or setting whose reminders, time zone, archive, or delete state changed; `register_device(endpoint, p256dh, auth, user_agent) returns uuid` and `remove_device(endpoint)` for `authenticated`.
- Produces, TypeScript: `effectiveReminders(task, section, place, settings): { rules: ReminderRule[]; from: 'task' | 'class' | 'list' | 'app' }`, for showing which setting applies.

- [ ] **Step 1: Write the failing tests** (home zone America/New_York; the clock is passed in through a `memo_now()` SQL function the harness overrides):

| Case | Expected `fire_at` |
| --- | --- |
| Class task due 2027-03-15, no time | 2027-03-14 22:00Z (clocks changed that day) |
| Class task due 2027-03-13 17:00 | 2027-03-12 23:00Z and 2027-03-13 21:00Z |
| Same task in a plain list | none |
| Class set to `[]`, task set to `[{"type":"before","minutes":30}]` | only 30 minutes before |

Also: changing the app default updates inheriting tasks and leaves overridden ones; finishing, deleting, or archiving removes pending ones, and undoing brings them back; a task added at 20:00 for tomorrow gets no evening reminder; a task added offline at 17:50 and synced at 18:10 gets it at once; editing the title of an old task adds nothing; a sent reminder isn't recreated by an edit; user B can't see or change A's devices or reminders.

- [ ] **Step 2:** Run `npm test reminders`. Expected: FAIL.
- [ ] **Step 3:** Implement. The closest non-null rule set wins: task, section, place, then the default for semesters or for everything else. Insert a time only if it is later than `p_since`, which is the op's `at` kept between 7 days ago and now; if the time has passed but the task isn't due yet, it stays pending and goes out on the next run. Delete pending rows no longer wanted.
- [ ] **Step 4:** Run again. Expected: PASS. Commit `work out reminder times`.

### Task 14: Sending reminders

**Files:**
- Create: `supabase/functions/send-reminders/index.ts`, `supabase/functions/send-reminders/send.ts`, `supabase/migrations/0100_cron.sql`, `supabase/config.toml`
- Modify: `supabase/migrations/0003_reminders.sql` (claim and record functions)
- Test: `tests/db/claim.test.ts`, `supabase/functions/send-reminders/send.test.ts`

**Interfaces:**
- Produces, SQL for `service_role` only: `claim_reminders(p_limit int) returns jsonb`, an array of `{ reminder_id, title, body, url, devices: [{ id, endpoint, p256dh, auth }] }` with only devices not yet delivered; `record_delivery(p_reminder uuid, p_device uuid, p_result text)` with `'sent' | 'gone' | 'failed'`.
- Produces: `sendAll(claims, push: PushFn, record: RecordFn): Promise<{ sent: number; failed: number }>`; push payload `{ id, title, body, url }`, where body reads "Biology 101, due tomorrow" or "Biology 101, due at 5:00 PM".

- [ ] **Step 1: Write the failing tests:** two overlapping claims never return the same reminder; one never recorded is claimed again after 2 minutes; if one of two devices fails, only that one is retried; 404 and 410 delete the device; after 24 hours a reminder becomes `failed`; an owner with no devices gives `skipped`; one endpoint throwing doesn't stop the others; `authenticated` can't call either function.
- [ ] **Step 2:** Implement. Claiming uses `for update skip locked` and sets `next_try` 2 minutes ahead, doubling to at most 30. Send with `npm:web-push@4`, TTL 24 hours, urgency high, `topic` set to the reminder ID without hyphens (32 characters, the limit). First check that package under `supabase functions serve` or the hosted project; if it fails in Deno, use `web-push-neo` behind the same `PushFn`.
- [ ] **Step 3:** The function sets `verify_jwt = false` and answers 401 unless header `x-cron-secret` equals its `CRON_SECRET` secret, compared in constant time. `0100_cron.sql` enables `pg_cron` and `pg_net`, schedules `send-reminders` at `* * * * *` using `project_url` and `cron_secret` from Vault, and schedules a daily cleanup of `cron.job_run_details` and `applied_ops` older than 30 days. No secret values appear in the file, only the two Vault names in a comment.
- [ ] **Step 4:** Run `npm test claim send`. Expected: PASS. Commit `send reminders every minute`.

### Task 15: Reminders on the device

**Files:**
- Create: `src/push/register.ts`, `src/settings/ReminderSettings.tsx`, `src/settings/InstallGuide.tsx`
- Modify: `src/sw.ts`, `src/task/TaskSheet.tsx`, `src/places/SemesterForm.tsx`, `src/places/ListForm.tsx`, `src/settings/Settings.tsx`
- Test: `src/push/register.test.ts`, `src/settings/reminders.test.tsx`

**Interfaces:**
- Consumes: `register_device`, `effectiveReminders`.
- Produces: `pushState(): 'needs_install' | 'ask' | 'on' | 'blocked' | 'unsupported'`; `enablePush()`; `refreshPush()`, run at every open, which registers again if the subscription changed; `<ReminderPicker value inherited onChange />`, used for the app, a class, a list, and a task.

- [ ] **Step 1: Write the failing tests:** an iPhone browser tab gives `needs_install` and shows the Home Screen steps (Share, then Add to Home Screen, then open Memo from there); permission is requested only from a tap; `blocked` explains where to turn it back on; the picker shows "Uses Biology 101's setting: 6:00 PM the evening before" when inheriting, and offers "Use the default" after a change; a different evening time or minutes before can be chosen at every level; "None" is stored as `[]`; when the device's zone differs from `home_tz`, Memo asks once per zone "Move reminder times to Pacific time?"; the service worker shows a notification with `tag` set to the reminder ID, and tapping it focuses an open window or opens one at `/task/:id`.
- [ ] **Step 2:** Implement. The worker always shows a notification for every push, because iPhones cancel subscriptions that don't. Settings has "Send a test reminder", which adds a one-off due in the next minute through the real path (SQL function `test_reminder()`, added to `0003`, making a reminder with no task). Signing out calls `remove_device`, so a shared computer stops getting reminders.
- [ ] **Step 3:** Run `npm test src/push src/settings`. Expected: PASS. Commit `turn on reminders from the app`.

### Task 16: Daily keep-alive and backup

**Files:**
- Create: `api/daily.ts`, `api/_backup.ts`, `scripts/restore.ts`, `vercel.json`
- Test: `tests/backup.test.ts`

**Interfaces:**
- Produces: `runBackup({ readTable, blob, ping, today }): Promise<void>`; file `backups/YYYY-MM-DD.json` holding `{ version: 1, taken_at, tables }`; `npm run restore -- <file>`.

- [ ] **Step 1: Write the failing tests:** all owned tables are included, read in pages of 1,000; the 31st backup removes the oldest and nothing outside `backups/`; if reading or uploading fails, `ping` isn't called and no old backup is removed; a backup restored into an empty PGlite database gives identical rows; restore refuses a database that already has tasks.
- [ ] **Step 2:** Implement as a private Vercel Schedules function: `handleSchedule` from `@vercel/schedules`, trigger `schedule/v1beta`, schedule `0 9 * * *`. The store is a private Vercel Blob. `vercel.json` also sends every non-file path to `/index.html` and sets a Content-Security-Policy allowing only Memo itself and the Supabase project.
- [ ] **Step 3:** For "fails twice in a row, email the owner": after a good run, call `HEALTHCHECK_URL` from healthchecks.io (period 1 day, grace 1 day), which emails when calls stop. This also catches the job not running at all.
- [ ] **Step 4:** Run `npm test backup`. Expected: PASS. Commit `back up every day`.

### Task 17: Whole-app checks

**Files:**
- Create: `e2e/server.ts` (PGlite behind the HTTP test backend), `e2e/journey.spec.ts`, `e2e/access.spec.ts`

- [ ] **Step 1:** `journey.spec.ts`: create a semester with three classes, reload, and land on it; add a task offline, reconnect, and see it in a second browser context; edit that task in both contexts while offline, reconnect, and see both changes; from Settings, reach the semester in one tap.
- [ ] **Step 2:** `access.spec.ts`: run `@axe-core/playwright` on each screen with no serious or critical findings; complete add, tick, move, and delete by keyboard only; with 1,000 stored tasks and 4x CPU slowdown, an offline reopen shows task cards within 1 second.
- [ ] **Step 3:** Run `npm run e2e -- --trace off`. Expected: PASS. Fix what fails in the file that owns it. Commit `check the whole app end to end`.

### Task 18: Put it online

Needs the owner: a Supabase account, a Vercel account, and a healthchecks.io account, all free.

- [ ] **Step 1:** Create the Supabase project. Turn off sign-ups. Push migrations, deploy the function, make VAPID keys and a random `CRON_SECRET`, and set them as function secrets and in Vault. Create the owner's account from the dashboard. Set the site URL so reset links return to Memo. The built-in email service only reaches the project's own team, 2 messages an hour, which covers one owner; inviting others needs a custom email service.
- [ ] **Step 2:** Create the Vercel project and private Blob store. Set the public variables from `.env.example`, plus `SUPABASE_SECRET_KEY` and `HEALTHCHECK_URL` for the daily function only. Deploy.
- [ ] **Step 3:** Run the Task 4 privacy tests again over the live API with two throwaway accounts, then delete them. Confirm the built files contain no secret key: `grep -rE "sb_secret_|service_role" dist` prints nothing.
- [ ] **Step 4:** Run the daily job once with `vercel schedules invoke`, see the backup, and restore it into a local test database.
- [ ] **Step 5:** With the owner, on the real iPhone: add to the Home Screen, swipe between classes, do the same with VoiceOver on, get a test reminder with Memo closed, add a task in airplane mode and see it on the Mac afterward. Check the board in Safari and Chrome on the Mac and in Edge on Windows.
- [ ] **Step 6:** Update `README.md` with what Memo is, how to run it, and how to host a copy. Commit `document setup`.

## Left for later stages

- The server records replaced values from day one; the screen for bringing them back arrives with Trash in stage 2.
- Finished tasks from ended semesters stay in place. Erasing deleted rows after 30 days arrives with Trash, together with a full refresh for devices away longer than that.
