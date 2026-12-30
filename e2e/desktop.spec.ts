import { expect, test, type Page } from '@playwright/test'
import { addSemester, computer, signIn } from './app.ts'

test.use(computer)
const CLASSES = ['Biology 101', 'World History', 'Studio Art', 'Creative Writing', 'Statistics Lab', 'Music Theory']
const region = (page: Page, name: string) => page.getByRole('region', { name })

async function board(page: Page) {
  await signIn(page)
  await addSemester(page, CLASSES)
  await region(page, 'Biology 101').getByRole('button', { name: 'Add one' }).click()
  await page.getByLabel('New task').fill('Lab')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(region(page, 'Biology 101').getByRole('link', { name: 'Lab' })).toBeVisible()
}

async function drag(page: Page, to: { x: number; y: number }, drop = true) {
  const box = (await page.getByRole('link', { name: 'Lab' }).boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + 30, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 8 })
  if (drop) await page.mouse.up()
}
const middle = async (page: Page, name: string) => {
  const box = (await region(page, name).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + 120 }
}

test('dragging a card to another class moves it, with undo', async ({ page }) => {
  await board(page)
  await drag(page, await middle(page, 'World History'))
  await expect(region(page, 'World History').getByRole('link', { name: 'Lab' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(region(page, 'Biology 101').getByRole('link', { name: 'Lab' })).toBeVisible()
})

test('dropping outside the classes, or pressing Escape, changes nothing', async ({ page }) => {
  await board(page)
  await drag(page, { x: 100, y: 700 })
  await expect(region(page, 'Biology 101').getByRole('link', { name: 'Lab' })).toBeVisible()
  await drag(page, await middle(page, 'World History'), false)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(region(page, 'Biology 101').getByRole('link', { name: 'Lab' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a click still opens the task', async ({ page }) => {
  await board(page)
  await page.getByRole('link', { name: 'Lab' }).click()
  await expect(page.getByRole('dialog', { name: 'Task' })).toBeVisible()
})

test('many classes scroll inside the board, not the page', async ({ page }) => {
  await board(page)
  const sizes = await page.evaluate(() => {
    const columns = document.querySelector('.columns')!
    return { page: document.documentElement.scrollWidth - innerWidth, board: columns.scrollWidth - columns.clientWidth }
  })
  expect(sizes.page).toBe(0)
  expect(sizes.board).toBeGreaterThan(0)
})
