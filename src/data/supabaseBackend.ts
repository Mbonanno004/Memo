import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { WrongPasswordError, type AuthApi, type Services } from '../auth/services.ts'
import { isUnreadable, SignedOutError, UnreadableError, type Backend, type OpResult, type PullResult } from './backend.ts'

/** Shown to callers as a network failure, which means "try again later". */
const unreachable = () => new TypeError("Can't reach the server")

function supabaseAuth(client: SupabaseClient): AuthApi {
  return {
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password })
      if (error) {
        if (error.code === 'invalid_credentials') throw new WrongPasswordError()
        throw isAuthRetryableFetchError(error) ? unreachable() : error
      }
      return data.user.id
    },
    async requestReset(email) {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      if (error) throw isAuthRetryableFetchError(error) ? unreachable() : error
    },
    async setPassword(password) {
      const { error } = await client.auth.updateUser({ password })
      if (error) throw isAuthRetryableFetchError(error) ? unreachable() : error
    },
    async signOut() {
      await client.auth.signOut({ scope: 'local' })
    },
    onRecovery(callback) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY' && session) callback(session.user.id)
      })
      return () => data.subscription.unsubscribe()
    },
  }
}

export function supabaseBackend(client: SupabaseClient, userId: string): Backend {
  async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data: auth, error: authError } = await client.auth.getSession()
    if (authError && isAuthRetryableFetchError(authError)) throw unreachable()
    // Never send one person's changes under another person's sign-in.
    if (auth.session?.user.id !== userId) throw new SignedOutError()
    const { data, error, status } = await client.rpc(name, args)
    if (!error) return data as T
    if (status === 401) throw new SignedOutError()
    if (status === 0) throw unreachable()
    if (isUnreadable(error.code)) throw new UnreadableError(error.message)
    throw new Error(`${name}: ${error.message}`)
  }

  return {
    push: (device, ops) => call<OpResult[]>('apply_ops', { p_device: device, p_ops: ops }),
    pull: (rev) => call<PullResult>('pull_since', { p_rev: rev }),
    registerDevice: ({ endpoint, p256dh, auth }) =>
      call('register_device', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_user_agent: navigator.userAgent }),
    removeDevice: (endpoint) => call('remove_device', { p_endpoint: endpoint }),
    testReminder: () => call('test_reminder', {}),
    onRemoteChange(callback) {
      const channel = client
        .channel(`revs-${userId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'owner_revs', filter: `owner=eq.${userId}` },
          callback,
        )
        // Joining again after a dropped connection may have missed something.
        .subscribe((state) => state === 'SUBSCRIBED' && callback())
      return () => void client.removeChannel(channel)
    },
  }
}

export function supabaseServices(url: string, key: string): Services {
  const client = createClient(url, key)
  return { auth: supabaseAuth(client), backend: (userId) => supabaseBackend(client, userId) }
}
