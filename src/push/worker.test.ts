import { expect, test, vi } from 'vitest'
import { openTask, showPush } from './worker.ts'

const id = '7b0c3f0e-0000-4000-8000-000000000001'

test('shows what the server sent, tagged so a repeat replaces it', async () => {
  const showNotification = vi.fn(async () => {})
  await showPush({ showNotification }, { json: () => ({ id, title: 'Lab', body: 'Biology 101, due tomorrow', url: '/task/1' }) })
  expect(showNotification).toHaveBeenCalledWith(
    'Lab',
    expect.objectContaining({ tag: id, body: 'Biology 101, due tomorrow', data: { url: '/task/1' } }),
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
