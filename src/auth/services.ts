import type { Backend } from '../data/backend.ts'

export class WrongPasswordError extends Error {}

export interface AuthApi {
  /** Gives the account's ID. Throws WrongPasswordError when the email or password is wrong. */
  signIn(email: string, password: string): Promise<string>
  requestReset(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  signOut(): Promise<void>
  /** Calls back when someone arrives through a reset link. */
  onRecovery(callback: (userId: string) => void): () => void
}

/** Everything Memo needs from outside the device. */
export interface Services {
  auth: AuthApi
  backend(userId: string): Backend
}
