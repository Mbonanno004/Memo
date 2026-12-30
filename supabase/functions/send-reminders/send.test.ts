import { expect, test, vi } from 'vitest'
import { sameSecret, sendAll, type Claim } from './send.ts'

const claim = (id: string, ...devices: string[]): Claim => ({
  reminder_id: id,
  title: 'Lab',
  body: 'Biology 101',
  due_date: '2027-03-02',
  due_time: null,
  url: '/task/1',
  devices: devices.map((d) => ({ id: d, endpoint: `https://web.push.apple.com/${d}`, p256dh: 'k', auth: 'a' })),
})

test('records what happened on each device, whatever happens on the others', async () => {
  const push = vi.fn(async (device: { id: string }) => {
    if (device.id === 'throws') throw new Error('network')
    return { ok: 201, gone: 410, missing: 404, busy: 503 }[device.id]!
  })
  const recorded: string[][] = []
  const totals = await sendAll(
    [claim('r1', 'throws', 'ok', 'gone'), claim('r2', 'missing', 'busy')],
    push,
    async (...args) => void recorded.push(args),
  )
  expect(recorded.sort()).toEqual([
    ['r1', 'gone', 'gone'],
    ['r1', 'ok', 'sent'],
    ['r1', 'throws', 'failed'],
    ['r2', 'busy', 'failed'],
    ['r2', 'missing', 'gone'],
  ])
  expect(totals).toEqual({ sent: 1, failed: 2 })
  expect(push).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'ok' }),
    JSON.stringify({ id: 'r1', title: 'Lab', body: 'Biology 101', due_date: '2027-03-02', due_time: null, url: '/task/1' }),
    'r1',
  )
})

test('a failure to record one does not stop the rest', async () => {
  const seen: string[] = []
  await sendAll([claim('r1', 'a', 'b')], async () => 201, async (_r, device) => {
    seen.push(device)
    if (device === 'a') throw new Error('database')
  })
  expect(seen.sort()).toEqual(['a', 'b'])
})

test('checks the shared secret', async () => {
  expect(await sameSecret('abc', 'abc')).toBe(true)
  expect(await sameSecret('abd', 'abc')).toBe(false)
  expect(await sameSecret(null, 'abc')).toBe(false)
  expect(await sameSecret('', '')).toBe(false)
  expect(await sameSecret(null, undefined)).toBe(false)
})
