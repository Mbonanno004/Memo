import { expect, test, type Page } from '@playwright/test'
import { addSemester, phone, signIn } from './app.ts'

test.use(phone)

const add = async (page: Page, text: string) => {
  await page.getByRole('button', { name: 'Add a task' }).click()
  await page.getByLabel('New task').fill(text)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Close' }).click()
}
const offlineReady = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null)

test('a semester, from setup to two devices that both went offline', async ({ page, browser }) => {
  const email = await signIn(page)
  await addSemester(page, ['Biology 101', 'World History', 'Studio Art'])

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Spring 2027' })).toBeVisible()
  await page.goto('/settings')
  await page.getByRole('navigation').getByRole('link', { name: 'Spring 2027' }).click()
  await expect(page.getByRole('region', { name: 'Biology 101' })).toBeVisible()

  // Seeing it here also means the first device has sent everything.
  const other = await (await browser.newContext(phone)).newPage()
  await other.goto('/')
  await other.getByLabel('Email').fill(email)
  await other.getByLabel('Password').fill('secret')
  await other.getByRole('button', { name: 'Sign in' }).click()
  await expect(other.getByRole('heading', { level: 1, name: 'Spring 2027' })).toBeVisible()

  await offlineReady(page)
  await page.context().setOffline(true)
  await add(page, 'Lab write-up')
  await expect(page.getByText('Offline. Changes are saved on this device.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Lab write-up')).toBeVisible()

  await expect(other.getByText('Lab write-up')).toBeHidden()
  await page.context().setOffline(false)
  await expect(other.getByText('Lab write-up')).toBeVisible()

  // Different fields of one task, changed on both while neither can hear the other.
  await offlineReady(other)
  await Promise.all([page, other].map((p) => p.context().setOffline(true)))
  await page.getByText('Lab write-up').click()
  await page.getByLabel('Title').fill('Lab 2 write-up')
  await page.getByRole('button', { name: 'Close' }).click()
  await other.getByText('Lab write-up').click()
  await other.getByLabel('Notes').fill('Bring goggles')
  await other.getByRole('button', { name: 'Close' }).click()
  await Promise.all([page, other].map((p) => p.context().setOffline(false)))
  for (const p of [page, other]) {
    await p.getByText('Lab 2 write-up').click()
    await expect(p.getByLabel('Notes')).toHaveValue('Bring goggles')
  }
  await other.context().close()
})
