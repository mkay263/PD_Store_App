import { chromium, webkit, devices } from 'playwright'
import { setupPush } from './push.ts'
import { appFor } from '../server/app.ts'
import { database, addUser } from '../server/db.ts'
import { once } from 'node:events'
import express from 'express'
import assert from 'node:assert/strict'
const db = await database('memory://')
const password = 'UI-test-2026!'
await db.transaction((q) =>
  addUser(
    q,
    { name: 'Admin PD', username: 'admin', phone: '0990000000', password, dept: 'Bán hàng' },
    1,
    true,
  ),
)
await setupPush(db)
const app = appFor(db)
app.use(express.static('dist'))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const safari = process.env.PD_WEBKIT === '1'
const browser = await (safari ? webkit : chromium).launch({
  executablePath: safari ? undefined : process.env.PD_BROWSER,
})
const errors = []
try {
  const p = await browser.newPage({ ...devices['iPhone 13'], viewport: { width: 375, height: 812 } }),
    a = await browser.newPage()
  for (const page of [p, a]) {
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('401')) console.log(m.text().slice(0, 130))
    })
    await page.goto(url)
  }
  await p.evaluate(() => navigator.serviceWorker.ready)
  for (const width of [320, 375, 390, 430]) {
    await p.setViewportSize({ width, height: 844 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await p.reload()
  await p.waitForSelector('[name=login]')
  await p.context().setOffline(true)
  await p.waitForSelector('.offline')
  await p.context().setOffline(false)
  await p.locator('.offline').waitFor({ state: 'hidden' })
  await p.locator('.signup button').click()
  for (const [k, v] of Object.entries({
    name: 'Đăng ký mới',
    phone: '0901000999',
    username: 'demo.abc',
    password,
    confirm: password,
  }))
    await p.fill('[name=' + k + ']', v)
  await p.locator('.wide').click()
  await p.waitForSelector('[name=login]')
  console.log('registration passed')
  async function login(page, login) {
    await page.fill('[name=login]', login)
    await page.fill('[name=password]', password)
    await page.locator('.wide').click()
    await page.waitForSelector('.shell')
  }
  await login(a, 'admin')
  await a.locator('article .activity').filter({ hasText: 'Đăng ký mới' }).first().click()
  await a.locator('dialog [name=state]').selectOption('1')
  await a.locator('dialog button.primary').first().click()
  await a.locator('dialog').waitFor({ state: 'hidden' })
  await p.locator('[name=remember]').check()
  await login(p, 'demo.abc')
  await p.reload()
  await p.waitForSelector('.shell')
  assert(
    (await p.context().cookies()).some(
      (c) => c.name === 'pd_session' && c.httpOnly && c.expires > Date.now() / 1000,
    ),
  )
  for (const width of [320, 375, 390, 430]) {
    await p.setViewportSize({ width, height: 852 })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  }
  assert.equal(await p.locator('nav button').filter({ hasText: 'Nhân viên' }).count(), 0)
  await p.locator('article .primary').first().click()
  await p.locator('article .primary').filter({ hasText: 'Tan làm' }).waitFor()
  console.log('UI register, approval, login, punch employee OK')
  await a.locator('nav button').filter({ hasText: 'Chấm công' }).first().click()
  await a.locator('article tr').filter({ hasText: 'Đăng ký mới' }).waitFor()
  console.log('Admin attendance sync OK')
  await a.locator('nav button').filter({ hasText: 'Bán hàng' }).click()
  await p.locator('.dock button').first().click()
  await p.locator('.quick button').filter({ hasText: 'Bán hàng' }).click()
  const imei = 'TEST-' + Date.now()
  const dialog = p.locator('dialog')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  for (const [name, value] of Object.entries({
    name: 'iPhone 14 Test',
    imei,
    condition: 'Mới',
    price: '12340000',
    customer: 'Bảo mật',
  }))
    await dialog.locator('[name=' + name + ']').fill(value)
  assert.equal(await dialog.locator('input[capture=environment]').count(), 1)
  await dialog.locator('input[capture=environment]').setInputFiles('public/icon-192.png')
  await dialog.locator('[name=payment]').selectOption({ index: 1 })
  await p.context().setOffline(true)
  await dialog.locator('button.primary').click()
  await dialog.locator('.offline').waitFor()
  assert.equal(await a.locator('tr').filter({ hasText: imei }).count(), 0)
  await p.context().setOffline(false)
  await dialog.locator('.offline').waitFor({ state: 'hidden' })
  await dialog.locator('button.primary').click()
  await dialog.waitFor({ state: 'hidden' })
  await a.locator('tr').filter({ hasText: imei }).waitFor()
  console.log('SSE OK')
  const [dl] = await Promise.all([a.waitForEvent('download'), a.getByText('Xuất Excel').first().click()])
  assert(dl.suggestedFilename().endsWith('.xlsx'))
  assert(await dl.path())
  await a.locator('tr').filter({ hasText: imei }).first().click()
  await a.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth > 0)
  await p.context().setOffline(true)
  await p.reload()
  assert((await p.locator('body').innerText()).includes('Internet'))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
  await db.close()
}
