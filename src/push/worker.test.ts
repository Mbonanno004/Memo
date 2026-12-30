import { expect, test, vi } from 'vitest'
import { openTask, showPush } from './worker.ts'

const id = '7b0c3f0e-0000-4000-8000-000000000001'

test('shows what the server sent, tagged so a repeat replaces it', async () => {
  const showNotification = vi.fn(async () => {})
  await showPush({ showNotification }, { json: () => ({ id, title: 'Lab', body: 'Biology 101', url: '/task/1' }) })
  expect(showNotification).toHaveBeenCalledWith(
    'Lab',
    expect.objectContaining({ tag: id, body: 'Biology 101', data: { url: '/task/1' } }),
  )
})

test('shows something for every push, even an unreadable one', async () => {
  const showNotification = vi.fn(async () => {})
  await showPush({ showNotification }, null)
  await showPush({ showNotification }, { json: () => { throw new SyntaxError() } })
  expect(showNotification).toHaveBeenCalledTimes(2)
  expect(showNotification).toHaveBeenCalledWith('Memo', expect.objectContaining({ body: 'You have a reminder.' }))
})

test('tapping one goes to the open window', async () => {
  const window = { focus: vi.fn(async () => {}), postMessage: vi.fn() }
  const openWindow = vi.fn(async () => {})
  await openTask({ matchAll: async () => [window], openWindow }, { url: '/task/1' })
  expect(window.focus).toHaveBeenCalled()
  expect(window.postMessage).toHaveBeenCalledWith({ open: '/task/1' })
  expect(openWindow).not.toHaveBeenCalled()
})

test('tapping one opens Memo when it is closed', async () => {
  const openWindow = vi.fn(async () => {})
  await openTask({ matchAll: async () => [], openWindow }, { url: '/task/1' })
  expect(openWindow).toHaveBeenCalledWith('/task/1')
})

test('works out today and tomorrow when it is shown, not when it was sent', async () => {
  const showNotification = vi.fn(async (_title: string, _options: NotificationOptions) => {})
  const body = async (today: Date, due_time: string | null) => {
    await showPush({ showNotification }, { json: () => ({ id, title: 'Quiz', body: 'Biology 101', due_date: '2027-01-28', due_time, url: '/task/1' }) }, today)
    return showNotification.mock.lastCall![1].body
  }
  expect(await body(new Date(2027, 0, 27, 18), null)).toBe('Biology 101, due tomorrow')
  expect(await body(new Date(2027, 0, 27, 18), '17:00')).toBe('Biology 101, due tomorrow at 5:00 PM')
  expect(await body(new Date(2027, 0, 28, 8), null)).toBe('Biology 101, due today')
  expect(await body(new Date(2027, 0, 28, 8), '17:00')).toBe('Biology 101, due at 5:00 PM')
  expect(await body(new Date(2027, 0, 29, 8), null)).toBe('Biology 101, due yesterday')
})
