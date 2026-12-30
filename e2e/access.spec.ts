import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addSemester, computer, newEmail, phone, signIn } from './app.ts'

/** Fills an account on the server before anyone signs in to it. */
async function fill(email: string, count: number) {
  const post = async (path: string, body: unknown) =>
    (await fetch(`http://localhost:4174${path}`, { method: 'POST', body: JSON.stringify(body) })).json()
  const { userId } = await post('/sign-in', { email, password: 'secret' })
  const op = (table: string, row_id: string, patch: object) => ({ id: crypto.randomUUID(), table, row_id, patch, base_rev: 0, at: new Date().toISOString() })
  const semester = crypto.randomUUID()
  const classes = ['Biology 101', 'World History', 'Studio Art', 'Creative Writing', 'Statistics Lab']
  const colors = ['blue', 'teal', 'orange', 'purple', 'gold']
  const ids = classes.map(() => crypto.randomUUID())
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  const ops = [
    op('places', semester, { kind: 'semester', name: 'Spring 2027' }),
    ...ids.map((id, i) => op('sections', id, { place_id: semester, name: classes[i], color: colors[i], position: i })),
    ...Array.from({ length: count }, (_, i) =>
      op('tasks', crypto.randomUUID(), { place_id: semester, section_id: ids[i % 5], title: `Reading ${i + 1}`, ...(i % 4 ? { due_date: day((i % 40) - 3) } : {}) }),
    ),
    op('settings', userId, { pins: [{ type: 'place', id: semester }], opening: { type: 'place', id: semester } }),
  ]
  for (let i = 0; i < ops.length; i += 200) {
    const results = await post('/push', { userId, device: '00000000-0000-4000-8000-000000000001', ops: ops.slice(i, i + 200) })
    expect(results.every((r: { status: string }) => r.status === 'ok')).toBe(true)
  }
}

async function open(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('secret')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Spring 2027' })).toBeVisible()
  await expect(page.getByText(/^Reading \d+$/).first()).toBeVisible()
}

for (const [device, options] of [['phone', phone], ['computer', computer]] as const) {
  test.describe(device, () => {
    test.use(options)
    test('every screen is readable with assistive technology', async ({ page }) => {
      test.slow()
      const check = async (screen: string) => {
        // Colors are measured only once any movement has ended.
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
        const { violations } = await new AxeBuilder({ page }).analyze()
        const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        expect.soft(bad.map((v) => `${screen}: ${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
      }
      await page.goto('/')
      await expect(page.getByLabel('Email')).toBeVisible()
      await check('sign in')
      const email = newEmail()
      await fill(email, 12)
      await open(page, email)
      await check('board')
      const board = page.url()
      await page.getByRole('button', { name: 'Show by due date' }).click()
      await check('by date')
      await page.goto(board)
      await page.getByRole('button', { name: 'Add a task' }).click()
      await page.getByLabel('New task').fill('Quiz Friday 5pm')
      await check('add')
      await page.keyboard.press('Escape')
      await page.getByRole('checkbox').first().click()
      await check('undo')
      await page.getByText(/^Reading \d+$/).first().click()
      await page.getByRole('button', { name: 'Change' }).click()
      await check('task')
      for (const path of ['/all', '/settings', '/new/semester', '/new/list', `${new URL(board).pathname}/edit`]) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await check(path)
      }
    })
  })
}

test.describe('keyboard only', () => {
  test.use(computer)
  test('adding, finishing, moving, and deleting a task', async ({ page }) => {
    await signIn(page)
    await addSemester(page, ['Biology 101', 'World History'])
    /** Presses Tab until the wanted control has focus. */
    const tabTo = async (role: Parameters<Page['getByRole']>[0], name: string | RegExp) => {
      const target = page.getByRole(role, { name, exact: true })
      await expect(target.first()).toBeVisible()
      for (let i = 0; i < 60; i++) {
        if (await target.evaluateAll((all) => all.some((el) => el === document.activeElement))) return
        await page.keyboard.press('Tab')
      }
      throw new Error(`Tab never reached ${name}`)
    }
    const press = (key: string) => page.keyboard.press(key)

    await tabTo('button', 'Add a task')
    await press('Enter')
    await expect(page.getByLabel('New task')).toBeFocused()
    await page.keyboard.type('Lab write-up')
    await press('Enter')
    await expect(page.getByRole('region', { name: 'Biology 101' }).getByText('Lab write-up')).toBeVisible()
    await press('Escape')
    await expect(page.getByLabel('New task')).toBeHidden()

    await tabTo('checkbox', /Lab write-up/)
    await press('Space')
    await expect(page.getByRole('region', { name: 'Biology 101' }).getByText('Lab write-up')).toBeHidden()
    await tabTo('button', 'Undo')
    await press('Enter')
    const card = page.getByRole('region', { name: 'Biology 101' }).getByText('Lab write-up')
    await expect(card).toBeVisible()

    await tabTo('combobox', 'Move Lab write-up to')
    await page.keyboard.type('World')
    await expect(page.getByRole('region', { name: 'World History' }).getByText('Lab write-up')).toBeVisible()

    await tabTo('link', /^Lab write-up/)
    await press('Enter')
    await tabTo('button', 'Delete')
    await press('Enter')
    await expect(page.getByText('Lab write-up', { exact: true })).toBeHidden()
  })
})

test.describe('speed', () => {
  test.use(phone)
  test('with 1,000 tasks on a slow phone, reopening offline takes under a second', async ({ page, context }) => {
    test.slow()
    const email = newEmail()
    await fill(email, 1000)
    await open(page, email)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.addInitScript(() => {
      new MutationObserver((_, watcher) => {
        if (![...document.querySelectorAll('main *, .content *')].some((el) => /^Reading \d+$/.test(el.textContent ?? ''))) return
        watcher.disconnect()
        // Two frames later it's on the screen.
        requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(window, { shownAt: performance.now() })))
      }).observe(document, { childList: true, subtree: true })
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const times: number[] = []
    for (let i = 0; i < 3; i++) {
      await page.reload()
      await page.waitForFunction(() => 'shownAt' in window)
      times.push(await page.evaluate(() => (window as unknown as { shownAt: number }).shownAt))
    }
    console.log('shown after', times.map(Math.round).join(', '), 'ms')
    // The middle one, so that one hiccup doesn't decide it.
    expect(times.sort((a, b) => a - b)[1]).toBeLessThan(1000)
  })
})
