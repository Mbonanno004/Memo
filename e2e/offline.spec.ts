import { expect, test } from '@playwright/test'

test('opens with no connection after the first visit', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Memo' })).toBeVisible()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await context.setOffline(true)
  await page.goto('/some/deep/link')
  await expect(page.getByRole('heading', { name: 'Memo' })).toBeVisible()
})
