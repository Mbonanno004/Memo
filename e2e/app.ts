import { expect, type Page } from '@playwright/test'

export const newEmail = () => `${crypto.randomUUID()}@example.com`

export async function signIn(page: Page, email = newEmail()) {
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('secret')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible()
  return email
}

export async function addSemester(page: Page, classes: string[], name = 'Spring 2027') {
  await page.goto('/new/semester')
  await page.getByLabel('Name', { exact: true }).fill(name)
  for (const [i, title] of classes.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Add a class' }).click()
    await page.getByLabel(`Class ${i + 1}`, { exact: true }).fill(title)
  }
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
export const computer = { viewport: { width: 1280, height: 800 } }

/** Drags a finger across the screen the way a person would. */
export async function swipe(page: Page, fromX: number, toX: number, y = 400) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.synthesizeScrollGesture', { x: fromX, y, xDistance: toX - fromX, yDistance: 0, speed: 1500 })
}
