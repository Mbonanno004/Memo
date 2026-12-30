import { expect, test } from '@playwright/test'
import { addSemester, phone, signIn, swipe } from './app.ts'

test.use(phone)
const CLASSES = ['Biology 101', 'World History', 'Studio Art', 'Creative Writing', 'Statistics Lab']

test('swiping moves between classes, and so does tapping a name', async ({ page }) => {
  await signIn(page)
  await addSemester(page, CLASSES)
  const pill = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(pill('Biology 101')).toHaveAttribute('aria-pressed', 'true')
  await swipe(page, 340, 40)
  await expect(pill('World History')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'World History' })).toBeInViewport({ ratio: 0.9 })
  await swipe(page, 40, 340)
  await expect(pill('Biology 101')).toHaveAttribute('aria-pressed', 'true')
  await pill('Studio Art').click()
  await expect(page.getByRole('region', { name: 'Studio Art' })).toBeInViewport({ ratio: 0.9 })
  await expect(pill('Studio Art')).toHaveAttribute('aria-pressed', 'true')
  await pill('Studio Art').press('ArrowRight')
  await expect(pill('Creative Writing')).toBeFocused()
  await expect(pill('Creative Writing')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Creative Writing' })).toBeInViewport({ ratio: 0.9 })
})

test('the page itself never scrolls sideways', async ({ page }) => {
  await signIn(page)
  await addSemester(page, CLASSES)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})
