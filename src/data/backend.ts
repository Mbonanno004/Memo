import type { Place, Section, Settings, Task } from '../domain/types.ts'

export interface Rows {
  places: Place
  sections: Section
  tasks: Task
  settings: Settings
}
export type TableName = keyof Rows
export const TABLES: TableName[] = ['places', 'sections', 'tasks', 'settings']

export interface Op {
  id: string
  table: TableName
  row_id: string
  patch: Record<string, unknown>
  /** The version of the row this device had when it made the change. */
  base_rev: number
  at: string
}

export interface OpResult {
  id: string
  status: 'ok' | 'kept' | 'refused'
  reason?: string
}

export type PullResult = { rev: number } & { [T in TableName]: Rows[T][] }

/** Thrown when the server no longer accepts this sign-in. */
export class SignedOutError extends Error {}

/** Where a browser's push service takes this device's reminders. */
export interface DeviceAddress {
  endpoint: string
  p256dh: string
  auth: string
}

export interface Backend {
  push(device: string, ops: Op[]): Promise<OpResult[]>
  pull(rev: number): Promise<PullResult>
  onRemoteChange(callback: () => void): () => void
  registerDevice(device: DeviceAddress): Promise<void>
  removeDevice(endpoint: string): Promise<void>
  testReminder(): Promise<void>
}
