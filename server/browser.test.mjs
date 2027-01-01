import { chromium, webkit, devices } from 'playwright'
import { setupPush } from './push.ts'
import { appFor } from '../server/app.ts'
import { database, addUser } from '../server/db.ts'
import { once } from 'node:events'
import express from 'express'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { local, marks } from '../shared/model.ts'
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
let deployment = await readFile('dist/index.html', 'utf8')
app.get('/', (_, res) => res.set('Cache-Control', 'no-store').send(deployment))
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
    name: 'Nguyễn Hoàng Minh Khôi',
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
  const today = local().slice(0, 10)
  const otherDay = today.slice(0, 8) + (today.endsWith('01') ? '02' : '01')
  const yesterday = local(new Date(Date.now() - 86400000)).slice(0, 10)
  await db.transaction(async (q) => {
    for (const day of new Set([otherDay, yesterday])) {
      await q('insert into attendance(owner,day,mark) select id,$1,$2 from profiles', [day, marks[3]])
    }
  })
  await login(a, 'admin')
  // Simulate a new Vite asset while the other window has unsaved input.
  await p.fill('[name=login]', 'draft')
  await p.locator('[name=login]').blur()
  deployment = deployment.replace('.css"', '.css?v=2"')
  const resume = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await resume(p)
  await resume(a)
  await a.waitForSelector('link[href$="?v=2"]', { state: 'attached' })
  await a.waitForSelector('.shell')
  assert.equal(await p.inputValue('[name=login]'), 'draft')
  assert.equal(await p.locator('link[href$="?v=2"]').count(), 0)
  await p.fill('[name=login]', '')
  await p.locator('[name=login]').blur()
  await resume(p)
  await p.waitForSelector('link[href$="?v=2"]', { state: 'attached' })
  await p.waitForSelector('[name=login]')
  assert.equal(await a.getByRole('button', { name: 'Vào làm' }).count(), 0)
  await a.getByText('Báo cáo hoạt động').waitFor()
  assert.equal(await a.locator('nav button').filter({ hasText: 'Cài đặt' }).count(), 0)
  assert.equal(await a.locator('.team-attendance').count(), 0)
  await a.locator('article .activity').filter({ hasText: 'Minh Khôi' }).first().click()
  assert.equal(await a.locator('dialog [name=name]').inputValue(), 'Nguyễn Hoàng Minh Khôi')
  assert.equal(await a.locator('dialog select[name=shift]').count(), 0)
  assert.equal(await a.locator('dialog').getByText(/Ca làm việc|Ca hành chính/).count(), 0)
  await a.locator('dialog [name=state]').selectOption('1')
  await a.locator('dialog button.primary').first().click()
  await a.locator('dialog').waitFor({ state: 'hidden' })
  await a.locator('.bell').click()
  const readAll = a.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' })
  const clearAll = a.getByRole('button', { name: 'Xóa tất cả thông báo', exact: true })
  const notices = a.locator('article .activity')
  await notices.first().waitFor()
  assert.equal(await a.locator('article .danger').count(), 1)
  assert.equal(await a.getByRole('button', { name: 'Đánh dấu đã đọc', exact: true }).count(), 0)
  if (await readAll.isEnabled()) await readAll.click()
  await a.locator('article button.link:disabled').filter({ hasText: 'Đánh dấu đã đọc tất cả' }).waitFor()
  const before = await notices.count()
  await clearAll.click()
  const confirmation = a.getByRole('dialog')
  await confirmation.getByRole('button', { name: 'Hủy' }).click()
  assert.equal(await notices.count(), before)
  await clearAll.click()
  await confirmation.getByRole('button', { name: 'Xác nhận xóa' }).click()
  await notices.first().waitFor({ state: 'hidden' })
  assert.ok(await clearAll.isDisabled())
  assert.ok(await readAll.isVisible())
  await a.locator('nav button').filter({ hasText: 'Tổng quan' }).first().click()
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
  await p.getByRole('button', { name: 'Vào làm', exact: true }).click()
  await p.getByText('Đã chấm công', { exact: true }).first().waitFor()
  await p.locator('.dock button').filter({ hasText: 'Chấm công' }).click()
  const calendar = p.locator('.calendar')
  await calendar.locator('.current-day .present').waitFor()
  assert.equal(await calendar.locator('.current-day').innerText().then((v) => v.includes('✓')), true)
  assert.equal(await p.locator('article table').count(), 0)
  assert.equal(await p.getByRole('button', { name: 'Vào làm', exact: true }).isDisabled(), true)
  await p.getByLabel('Tháng trước').click()
  assert.equal(await calendar.locator('.current-day').count(), 0)
  assert.ok(await calendar.locator('.absent').filter({ hasText: '×' }).count() > 0)
  await p.getByLabel('Tháng sau').click()
  await a.locator('aside .home-brand').click()
  await a.locator('header h2').filter({ hasText: 'Tổng quan' }).waitFor()
  await a.locator('nav button').filter({ hasText: 'Chấm công' }).first().click()
  const team = a.locator('.team-attendance')
  const presentStaff = team.locator('.team-line').filter({ hasText: 'Đi làm' }).filter({ hasText: 'Minh Khôi' })
  await presentStaff.waitFor()
  if (yesterday.slice(0, 7) !== today.slice(0, 7)) await team.getByLabel('Tháng trước').click()
  await team.getByRole('button', { name: yesterday.split('-').reverse().join('/') }).click()
  await team.locator('.team-line').filter({ hasText: 'Nghỉ' }).filter({ hasText: 'Minh Khôi' }).waitFor()
  await presentStaff.waitFor({ state: 'hidden' })
  await team.getByRole('button', { name: 'Hôm nay' }).click()
  await presentStaff.waitFor()
  assert.equal(await team.getByLabel('Tháng sau').isDisabled(), true)
  assert.equal(await a.getByRole('button', { name: 'Vào làm' }).count(), 0)
  async function checkDock() {
    const metrics = await p.evaluate(() => {
      const dock = document.querySelector('.dock').getBoundingClientRect()
      const article = document.querySelector('article').getBoundingClientRect()
      return [dock.bottom - innerHeight, article.bottom - dock.top, scrollY]
    })
    assert.deepEqual(metrics, [0, 0, 0])
  }
  await p.setViewportSize({ width: 393, height: 852 })
  for (const label of ['Bán hàng', 'Thu mua', 'Sửa chữa', 'Thêm']) {
    await p.locator('.dock button').filter({ hasText: label }).click()
    await checkDock()
    if (label === 'Thêm') {
      await p.locator('aside.open').waitFor()
      const visibleMenu = await p.locator('aside.open nav button:visible').allTextContents()
      assert.ok(visibleMenu.length > 0)
      assert.ok(!visibleMenu.some((text) => /Tổng quan|Chấm công|Bán hàng|Thu mua|Sửa chữa|Thông báo|Tài khoản|Cài đặt/.test(text)))
      await p.locator('.home-brand').click()
      await p.locator('aside.open').waitFor({ state: 'hidden' })
      await p.locator('header h2').filter({ hasText: 'Tổng quan' }).waitFor()
    } else if (label === 'Sửa chữa') {
      await p.getByRole('alert').waitFor()
    } else {
      await p.getByLabel('Tháng giao dịch').waitFor()
      await p.locator('article input[type=search]').focus()
      await p.setViewportSize({ width: 393, height: 520 })
      await p.locator('article input[type=search]').blur()
      await p.setViewportSize({ width: 393, height: 852 })
      await checkDock()
    }
  }
  for (const [label, message] of [['Sửa chữa', 'Liên hệ kĩ thuật'], ['Quảng cáo', 'Liên hệ Marketing']]) {
    await p.locator('.dock button').first().click()
    await p.locator('.quick button').filter({ hasText: label }).click()
    await p.getByRole('alert').filter({ hasText: message }).waitFor()
    assert.equal(await p.locator('dialog, article table').count(), 0)
  }
  for (const [page, label] of [[p, 'Thu mua'], [a, 'Sửa chữa']]) {
    if (page === p) await p.locator('.dock button').first().click()
    if (page === p) await page.locator('.quick button').filter({ hasText: label }).click()
    else {
      await a.locator('nav button').filter({ hasText: label }).first().click()
      const repairFilters = a.locator('article .filters')
      await repairFilters.locator('input[type=search]').waitFor()
      assert.equal(await repairFilters.locator('input, select').count(), 1)
      await a.getByRole('button', { name: 'Tạo mới' }).click()
    }
    const form = page.locator('dialog')
    const expected = ['name', 'imei', 'condition']
    if (label === 'Sửa chữa') expected.push('repairRequest')
    expected.push('price', 'payment')
    assert.deepEqual(await form.locator('input,select').evaluateAll((els) => els.map((el) => el.name)), expected)
    assert.ok(await form.getByLabel('Tình trạng máy').isVisible())
    if (label === 'Sửa chữa') assert.ok(await form.getByLabel('Nội dung cần sửa').isVisible())
    await page.keyboard.press('Escape')
    await form.waitFor({ state: 'hidden' })
  }
  await a.locator('nav button').filter({ hasText: 'Báo cáo' }).first().click()
  await p.locator('.dock button').first().click()
  await p.locator('.quick button').filter({ hasText: 'Bán hàng' }).click()
  const imei = 'TEST-' + Date.now()
  const dialog = p.locator('dialog')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  for (const [name, value] of Object.entries({
    name: 'iPhone 14 Test',
    imei,
    condition: 'Trầy nhẹ ở góc trái',
    price: '12340000',
  }))
    await dialog.locator('[name=' + name + ']').fill(value)
  assert.deepEqual(await dialog.locator('input,select').evaluateAll((els) => els.map((el) => el.name)),
    ['name', 'imei', 'condition', 'price', 'payment'])
  const payment = dialog.locator('[name=payment]')
  assert.deepEqual(await payment.locator('option').allTextContents(), ['Chưa chọn', 'Chuyển khoản', 'Tiền mặt'])
  assert.equal(await payment.inputValue(), '')
  deployment = deployment.replace('?v=2', '?v=3')
  await resume(p)
  await resume(a)
  await a.waitForSelector('link[href$="?v=3"]', { state: 'attached' })
  await a.locator('nav button').filter({ hasText: 'Báo cáo' }).first().click()
  assert.equal(await dialog.locator('[name=imei]').inputValue(), imei)
  assert.equal(await p.locator('link[href$="?v=3"]').count(), 0)
  await p.context().setOffline(true)
  await dialog.locator('button.primary').click()
  await dialog.locator('.offline').waitFor()
  assert.equal(await a.locator('tr').filter({ hasText: imei }).count(), 0)
  await p.context().setOffline(false)
  await dialog.locator('.offline').waitFor({ state: 'hidden' })
  await dialog.locator('button.primary').click()
  await dialog.waitFor({ state: 'hidden' })
  const adminRow = a.locator('tbody tr').filter({ hasText: imei })
  const ownRow = p.locator('tbody tr').filter({ hasText: imei })
  await adminRow.filter({ hasText: 'Chưa chọn' }).waitFor()
  await a.locator('nav button').filter({ hasText: 'Bán hàng' }).first().click()
  await a.getByLabel('Tháng giao dịch').waitFor()
  await a.locator('.monthly-trades summary').filter({ hasText: 'Minh Khôi' }).waitFor()
  await a.locator('.monthly-trades summary').filter({ hasText: '1 đơn' }).first().waitFor()
  await adminRow.filter({ hasText: today.split('-').reverse().join('/') }).waitFor()
  await a.getByLabel('Năm giao dịch').selectOption('2020')
  await a.getByLabel('Tháng giao dịch').selectOption({ label: 'Tháng 1' })
  await adminRow.waitFor({ state: 'hidden' })
  await a.locator('nav button').filter({ hasText: 'Báo cáo' }).first().click()
  await adminRow.filter({ hasText: 'Chưa chọn' }).waitFor()
  assert.match(await adminRow.getAttribute('class'), /device-incomplete/)
  const period = p.getByLabel('Tháng giao dịch')
  assert.equal(await period.inputValue(), today.slice(5, 7))
  assert.equal(await period.locator('option:checked').innerText(), 'Tháng ' + Number(today.slice(5, 7)))
  await p.getByLabel('Năm giao dịch').selectOption('2020')
  await period.selectOption({ label: 'Tháng 1' })
  await ownRow.waitFor({ state: 'hidden' })
  await p.getByRole('button', { name: 'Tháng này', exact: true }).click()
  await ownRow.click()
  await dialog.getByRole('button', { name: 'Chỉnh sửa' }).click()
  await payment.selectOption({ label: 'Chuyển khoản' })
  await dialog.locator('button.primary').click()
  await dialog.waitFor({ state: 'hidden' })
  await adminRow.filter({ hasText: 'Chuyển khoản' }).waitFor()
  assert.match(await adminRow.getAttribute('class'), /device-complete/)
  console.log('SSE OK')
  const [dl] = await Promise.all([a.waitForEvent('download'), a.getByText('Xuất Excel').first().click()])
  assert(dl.suggestedFilename().endsWith('.xlsx'))
  const workbook = unzipSync(await readFile(await dl.path()))
  const sheet = strFromU8(workbook['xl/worksheets/sheet1.xml'])
  assert.ok(sheet.includes('Tình trạng máy'))
  assert.ok(sheet.includes('Trầy nhẹ ở góc trái'))
  await a.locator('tr').filter({ hasText: imei }).first().click()
  await a.locator('dialog dd').filter({ hasText: imei }).waitFor()
  assert.equal(await a.locator('dialog dt').count(), 6)
  assert.equal(await a.locator('thead th').count(), 7)
  assert.ok(sheet.includes('Minh Khôi'))
  await a.locator('dialog dd').filter({ hasText: 'Trầy nhẹ ở góc trái' }).waitFor()
  assert.equal(await a.locator('dialog img.photo').count(), 0)
  await ownRow.click()
  await dialog.getByRole('button', { name: 'Xóa', exact: true }).click()
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click()
  await ownRow.waitFor({ state: 'hidden' })
  await adminRow.waitFor({ state: 'hidden' })
  await a.keyboard.press('Escape')
  await a.locator('dialog').waitFor({ state: 'hidden' })
  for (const page of [a, p]) {
    await page.locator('.person').click()
    await page.getByText('Chỉnh sửa thông tin cá nhân').click()
    const info = page.locator('dialog')
    await info.locator('[name=name]').fill('Nguyễn Văn Minh')
    await info.locator('[name=current]').fill(password)
    await info.getByRole('button', { name: 'Lưu thông tin' }).click()
    await info.waitFor({ state: 'hidden' })
    await page.locator('article h2').filter({ hasText: 'Văn Minh' }).waitFor()
  }
  assert.equal(await p.locator('.recovery').count(), 0)
  await a.locator('.recovery summary').click()
  await a.locator('.recovery [name=current]').fill(password)
  await a.getByRole('button', { name: 'Tạo mã khôi phục' }).click()
  const recoveryCode = await a.locator('dialog textarea').inputValue()
  await a.getByRole('button', { name: 'Đã lưu mã' }).click()
  await a.locator('aside button').filter({ hasText: 'Đăng xuất' }).click()
  await a.getByText('Quên mật khẩu?').click()
  await a.getByText('Admin có mã khôi phục').click()
  await a.fill('[name=login]', 'admin')
  await a.fill('[name=code]', recoveryCode)
  await a.fill('[name=password]', 'new-test-password')
  await a.fill('[name=confirm]', 'new-test-password')
  await a.locator('.wide').click()
  await a.locator('[name=remember]').waitFor()
  await p.context().setOffline(true)
  await p.reload()
  assert((await p.locator('body').innerText()).includes('Internet'))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
  await db.close()
}
