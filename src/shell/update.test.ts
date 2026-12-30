import { afterEach, expect, test, vi } from 'vitest'
import { reloadWhenIdle } from './update.ts'

let hidden = false
vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
const hide = () => {
  hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
}
afterEach(() => {
  hidden = false
  document.body.innerHTML = ''
})

test('a new version waits until Memo is out of sight', () => {
  const reload = vi.fn()
  reloadWhenIdle(reload)
  expect(reload).not.toHaveBeenCalled()
  hide()
  expect(reload).toHaveBeenCalledOnce()
})

test.each(['<dialog open></dialog>', '<form></form>'])('and until nothing is being filled in: %s', (html) => {
  const reload = vi.fn()
  document.body.innerHTML = html
  reloadWhenIdle(reload)
  hide()
  expect(reload).not.toHaveBeenCalled()
  document.body.innerHTML = ''
  hide()
  expect(reload).toHaveBeenCalledOnce()
})
