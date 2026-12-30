// Called every minute by pg_cron. See migrations/0100_cron.sql.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { sendNotification } from 'npm:web-push@4.0.0'
import { sameSecret, sendAll, type Claim } from './send.ts'

const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const supabase = createClient(env('SUPABASE_URL'), JSON.parse(env('SUPABASE_SECRET_KEYS')).default, {
  auth: { persistSession: false },
})

const vapidDetails = {
  subject: env('VAPID_SUBJECT'),
  publicKey: env('VAPID_PUBLIC_KEY'),
  privateKey: env('VAPID_PRIVATE_KEY'),
}

Deno.serve(async (request) => {
  if (!(await sameSecret(request.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET')))) {
    return new Response('Unauthorized', { status: 401 })
  }
  const { data, error } = await supabase.rpc('claim_reminders', { p_limit: 100 })
  if (error) {
    console.error('claim failed', error.message)
    return new Response('claim failed', { status: 500 })
  }
  const totals = await sendAll(
    data as Claim[],
    async (device, payload, reminderId) => {
      try {
        const response = await sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          payload,
          // The same topic lets a push service replace a repeat that hasn't been delivered yet.
          { vapidDetails, TTL: 24 * 60 * 60, urgency: 'high', topic: reminderId.replaceAll('-', ''), timeout: 10_000 },
        )
        return response.statusCode
      } catch (failure) {
        const status = (failure as { statusCode?: number }).statusCode
        if (status) return status
        throw failure
      }
    },
    async (reminder, device, result) => {
      const { error: failed } = await supabase.rpc('record_delivery', { p_reminder: reminder, p_device: device, p_result: result })
      if (failed) throw new Error(failed.message)
    },
  )
  return Response.json(totals)
})
