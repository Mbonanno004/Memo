export interface Device {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

export interface Claim {
  reminder_id: string
  title: string
  body: string
  due_date: string | null
  due_time: string | null
  url: string
  devices: Device[]
}

/** Sends to one device and gives the push service's status code. */
export type PushFn = (device: Device, payload: string, reminderId: string) => Promise<number>
export type RecordFn = (reminderId: string, deviceId: string, result: 'sent' | 'gone' | 'failed') => Promise<void>

export async function sendAll(claims: Claim[], push: PushFn, record: RecordFn): Promise<{ sent: number; failed: number }> {
  const totals = { sent: 0, failed: 0 }
  await Promise.all(
    claims.flatMap(({ devices, reminder_id, ...message }) =>
      devices.map(async (device) => {
        let result: 'sent' | 'gone' | 'failed' = 'failed'
        try {
          const status = await push(device, JSON.stringify({ id: reminder_id, ...message }), reminder_id)
          if (status >= 200 && status < 300) result = 'sent'
          else if (status === 404 || status === 410) result = 'gone'
          else console.error(`push service answered ${status}`)
        } catch (error) {
          console.error('push failed', error)
        }
        if (result === 'sent') totals.sent += 1
        if (result === 'failed') totals.failed += 1
        try {
          await record(reminder_id, device.id, result)
        } catch (error) {
          // Not recorded means it comes up again. A repeat beats a miss.
          console.error('could not record a delivery', error)
        }
      }),
    ),
  )
  return totals
}

/** Compares digests, so the time it takes says nothing about the secret. */
export async function sameSecret(given: string | null, expected: string | undefined): Promise<boolean> {
  if (!given || !expected) return false
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0
}
