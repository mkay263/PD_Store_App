import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setupPush, pushDelivery } from './push.ts'
import { appFor } from './app.ts'
import { database, addUser, postgresUrl } from './db.ts'
import { X509Certificate } from 'node:crypto'
import pg from 'pg'
import { member } from './work.ts'
import { prepareStore } from './setup.ts'
import { code, marks, modules, noticeText, shortName } from '../shared/model.ts'

test('Rút gọn tên và hiển thị dấu phân cách trên thông báo cũ', () => {
  assert.equal(shortName('Nguyễn Hoàng  Minh Khôi '), 'Minh Khôi')
  assert.equal(shortName('Khôi'), 'Khôi')
  assert.equal(shortName('Minh Khôi'), 'Minh Khôi')
  const old = 'Tạo ' + modules.sales + ' - ' + code('sales', 1) + ' - iPhone - Pro - 10.000.000 ₫'
  assert.equal(noticeText(old, 'sales/1'), 'Tạo ' + modules.sales + ' ⦁ ' + code('sales', 1) + ' ⦁ iPhone - Pro ⦁ 10.000.000 ₫')
})

test('Session pooler Supabase dùng CA riêng và xác minh tên máy chủ', () => {
  const local = 'postgresql://localhost/postgres'
  assert.equal(postgresUrl(local), local)
  const url =
    'postgresql://postgres.project:test%40pass@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=verify-full'
  const client = new pg.Client({ connectionString: postgresUrl(url) })
  assert.equal(client.password, 'test@pass')
  assert.equal(client.host, 'aws-1-ap-southeast-1.pooler.supabase.com')
  // pg resolves URL certificate paths to a TLS options object at runtime.
  const ssl: unknown = client.ssl
  assert.ok(ssl && typeof ssl === 'object' && 'ca' in ssl && typeof ssl.ca === 'string')
  assert.ok(!('rejectUnauthorized' in ssl) || ssl.rejectUnauthorized !== false)
  assert.match(new X509Certificate(ssl.ca).subject, /Supabase Root/)
  assert.equal(new URL(postgresUrl(url)).searchParams.get('sslmode'), 'verify-full')
})

test('PD Store · API và phân quyền PostgreSQL', async (t) => {
  const db = await database('memory://')
  await setupPush(db)
  const renderOrigin = 'https://pd-test.onrender.com'
  const server = appFor(db, true, renderOrigin).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await db.close()
  })
  const addr = server.address() as { port: number }
  function client() {
    let cookie = ''
    return async (path: string, body?: unknown, status = 200) => {
      const res = await fetch('http://127.0.0.1:' + addr.port + '/api/' + path, {
        headers: { cookie, 'Content-Type': 'application/json', origin: renderOrigin },
        ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      })
      const payload = res.headers.get('content-type')?.includes('image/')
        ? await res.text()
        : await res.json()
      assert.equal(res.status, status, path + ' ' + (payload.error || ''))
      const header = res.headers.get('set-cookie')
      if (path === 'login' && status === 200) assert.match(header || '', /; Secure/)
      cookie = header?.split(';')[0] ?? cookie
      return payload
    }
  }
  const admin = client(),
    a = client(),
    b = client()
  const password = 'test-only-123'
  const staff = { name: 'Nguyễn Hoàng Minh An', username: 'minh', phone: '0900000001', dept: 'Bán hàng', password }
  const firstAdmin = { ADMIN_USER: 'admin', ADMIN_PHONE: '0900000000', ADMIN_PASSWORD: password }
  await prepareStore(db, firstAdmin)
  await prepareStore(db, {})
  await db.migrate()
  await prepareStore(db, { ...firstAdmin, ADMIN_PASSWORD: 'different-on-restart' })
  await db.transaction(async (q) => {
    assert.equal((await q("select id from profiles where role='admin'")).length, 1)
    await addUser(q, { ...staff, username: 'tech', phone: '0900000002', dept: 'Kỹ thuật' }, 1)
  })
  await a('state', undefined, 401)
  await a('register', { ...staff, role: 'admin' }, 400)
  await a('register', staff)
  await a('login', { login: staff.phone, password }, 400)
  await admin('login', { login: 'admin', password })
  const subscription = {
    endpoint: 'https://web.push.apple.com/test',
    keys: { auth: 'B'.repeat(22), p256dh: 'A'.repeat(87) },
  }
  await admin('push-on', { ...subscription, endpoint: 'https://example.com/' }, 400)
  await admin('push-on', subscription)
  await admin('push-test', {})
  const pushed: { id: number; body?: string }[] = []
  const deliver = pushDelivery(db, renderOrigin, async (sub, payload) => {
    assert.equal(sub.endpoint, subscription.endpoint)
    pushed.push(JSON.parse(String(payload)))
    return { statusCode: 201, body: '', headers: {} }
  })
  await deliver()
  await deliver()
  assert.equal(pushed.length, 1)
  assert.ok(pushed[0].body?.endsWith(' ⦁ [Thử] Tạo ' + modules.sales + ' ⦁ ' + code('sales', 0) + ' ⦁ iPhone 15 ⦁ 10.000.000 ₫'))
  await admin('push-off', {})
  assert.equal((await admin('push-key', {})).enabled, false)
  const first = await admin('state')
  const employee = first.people.find((p: any) => p.username === 'minh')
  assert.equal(employee.name, staff.name)
  assert.equal(employee.role, 'employee')
  assert.equal(employee.state, 0)
  const profile = {
    id: employee.id,
    state: 1,
    tech: false,
    name: staff.name,
    dept: staff.dept,
  }
  assert.equal('shifts' in first, false)
  assert.equal('shift' in employee, false)
  await admin('profile', { ...profile, shift: 1 }, 400)
  await admin('shift', { name: 'abc', start: '08:00', finish: '17:00' }, 400)
  await admin('profile', profile)
  await admin('profile', { ...profile, id: 2, dept: 'Kỹ thuật', tech: true })
  await a('login', { login: staff.phone, password })
  await b('login', { login: 'tech', password })
  await a('profile', { ...profile, role: 'admin' }, 400)
  await a('shift', { name: 'abc', start: '08:00', finish: '17:00' }, 400)
  await admin('punch', {}, 400)
  await a('punch', { finish: false, start: '01:23' })
  await a('punch', {}, 400)
  await a('punch', { finish: true }, 400)
  const clocked = (await a('state')).attendance[0]
  assert.equal(clocked.mark, marks[0])
  assert.ok(clocked.start)
  assert.equal(clocked.finish, null)
  const other = await b('state')
  assert.equal(other.attendance.length, 0)
  assert(!other.people.some((p: any) => p.phone || p.password))
  const data = {
    name: 'iPhone 15',
    imei: 'AB123',
    condition: 'Máy mới, nguyên hộp',
    price: 10000000,
    payment: 'Tiền mặt',
  }
  const image = 'data:image/jpeg;base64,YWJj'
  const sale = { kind: 'sales', owner: 2, data }
  await a('record', { ...sale, data: { ...data, photo: image } }, 400)
  await admin('push-on', subscription)
  const row = await a('record', sale)
  await deliver()
  await admin('push-off', {})
  assert.equal(pushed.length, 2)
  const notice = (await admin('state')).notifications.find((n: any) => n.id === pushed[1].id)
  assert.equal(notice.message, 'Tạo ' + modules.sales + ' ⦁ ' + code('sales', row.id) + ' ⦁ iPhone 15 ⦁ 10.000.000 ₫')
  assert.equal(pushed[1].body, 'Minh An ⦁ ' + notice.message)
  await a('record', sale, 400)
  assert.equal((await a('state')).records[0].data.photo, undefined)
  await a('clear-notifications', { through: notice.id })
  await admin('clear-notifications', {}, 400)
  await admin('read', { id: notice.id })
  assert.ok((await admin('state')).notifications.find((n: any) => n.id === notice.id).seen)
  await admin('clear-notifications', { through: pushed[0].id })
  const remaining = (await admin('state')).notifications
  assert.ok(remaining.some((n: any) => n.id === notice.id))
  assert.ok(!remaining.some((n: any) => n.id <= pushed[0].id))
  await admin('clear-notifications', { through: notice.id })
  assert.deepEqual((await admin('state')).notifications, [])
  // Simulate an existing attachment from the previous release.
  await db.transaction((q) =>
    q("update private_details set data=data||$1::jsonb where kind='sales' and ref=$2", [
      { photo: image },
      row.id,
    ]),
  )
  const photo = (await a('state')).records[0].data.photo
  assert.match(photo, /^\/api\/photo/)
  assert.equal(await a(photo.slice(5)), 'abc')
  await b(photo.slice(5), undefined, 400)
  await admin(photo.slice(5))
  assert.deepEqual((await b('state')).records, [])
  const own = (await a('state')).records[0]
  assert.equal(own.owner, employee.id)
  assert.equal(own.data.price, data.price)
  assert.equal(own.data.condition, data.condition)
  assert.ok(own.data.at)
  assert.equal((await admin('state')).records[0].owner, employee.id)
  const update = { ...sale, id: row.id, version: 1 }
  await b('record', update, 400)
  await b('archive', { kind: 'sales', id: row.id, value: true }, 400)
  await a('record', { ...update, data: { ...data, photo: image } }, 400)
  await a('record', update)
  assert.equal(await a(photo.slice(5)), 'abc')
  await a('push-on', subscription)
  await admin('confirm', { kind: 'sales', id: row.id, value: true })
  await deliver()
  assert.equal(pushed.length, 3)
  const confirmation = (await a('state')).notifications.find((n: any) => n.id === pushed[2].id)
  assert.ok(confirmation.author)
  assert.equal(pushed[2].body, shortName(confirmation.author) + ' ⦁ ' + confirmation.message)
  await a('record', { ...update, version: 3 }, 400)
  await a('request', { kind: 'sales', id: row.id, data: { note: 'Điều chỉnh giá' } })
  const req = (await admin('state')).requests[0]
  await admin('review', { id: req.id, approve: true })
  await a('record', { ...update, version: 4 })
  await db.transaction(async (q) => {
    await member(q, 2)
    assert.deepEqual(await q('select data from private_details'), [])
    assert.deepEqual(await q('select id from sales'), [])
    assert.deepEqual(await q("update sales set data='{}' returning id"), [])
  })
  const repairInput = {
    kind: 'repair_orders',
    data: { ...data, condition: 'Loa bị rè', repairRequest: 'Thay loa ngoài' },
  }
  const technician = client(), marketer = client(), colleague = client()
  await db.transaction(async (q) => {
    await addUser(q, { ...staff, username: 'tech2', phone: '0900000006', dept: 'Kỹ thuật' }, 1)
    await addUser(q, { ...staff, username: 'ads1', phone: '0900000007', dept: 'Marketing' }, 1)
    await addUser(q, { ...staff, username: 'ads2', phone: '0900000008', dept: 'Marketing' }, 1)
  })
  await technician('login', { login: 'tech2', password })
  await marketer('login', { login: 'ads1', password })
  await colleague('login', { login: 'ads2', password })
  await a('record', repairInput, 400)
  await marketer('record', repairInput, 400)
  await b('record', { kind: 'repair_orders', data }, 400)
  await b('record', { ...repairInput, data: { ...repairInput.data, tech: 2 } }, 400)
  const repair = await b('record', repairInput)
  const job = (await technician('state')).records.find((r: any) => r.kind === 'repair_orders' && r.id === repair.id)
  assert.equal(job.data.condition, 'Loa bị rè')
  assert.equal(job.data.repairRequest, 'Thay loa ngoài')
  // A repair saved before these fields existed must still be editable.
  await db.transaction((q) =>
    q("update repair_orders set data=data-'condition'-'repairRequest' where id=$1", [repair.id]),
  )
  const legacy = { name: data.name, imei: data.imei, price: 200000, payment: data.payment }
  await b('record', { kind: 'repair_orders', id: repair.id, version: 1, data: legacy })
  const edited = (await b('state')).records.find((r: any) => r.kind === 'repair_orders' && r.id === repair.id)
  assert.equal(edited.data.price, legacy.price)
  assert.equal(edited.data.condition, undefined)
  await technician('record', { ...repairInput, id: repair.id, version: 2 })
  await b('record', { ...repairInput, id: repair.id, version: 2 }, 400)
  await a('record', { ...repairInput, id: repair.id, version: 3 }, 400)
  await technician('archive', { kind: 'repair_orders', id: repair.id, value: true }, 400)
  const repair2 = await technician('record', { ...repairInput, data: { ...repairInput.data, imei: 'TEAM-2' } })
  const repairs = (await b('state')).records.filter((r: any) => r.kind === 'repair_orders')
  assert.deepEqual(repairs.map((r: any) => r.id), [repair2.id, repair.id])
  assert.equal(repairs[1].owner, 2)
  assert.equal(repairs[1].version, 3)
  assert.deepEqual((await a('state')).records.filter((r: any) => r.kind === 'repair_orders'), [])
  await admin('record', repairInput)
  assert.equal((await technician('state')).records.filter((r: any) => r.kind === 'repair_orders').length, 3)
  await b('record', sale)
  const second = (await b('state')).records.filter((r: any) => r.kind === 'sales')
  assert.equal(second.length, 1)
  assert.equal(second[0].owner, 2)
  assert.equal(second[0].data.imei, data.imei)
  assert.equal((await a('state')).records.filter((r: any) => r.kind === 'sales').length, 1)
  await a('request', {
    kind: 'attendance',
    data: { day: '2025-01-02', mark: marks[0], note: 'Quên chấm' },
  })
  const request = (await admin('state')).requests[0]
  await admin('review', { id: request.id, approve: true })
  const adjusted = (await a('state')).attendance.find((r: any) => r.day === '2025-01-02')
  assert.equal(adjusted.mark, marks[0])
  assert.ok(!('shift' in adjusted))
  assert.equal(adjusted.finish, null)
  await admin('reset', { id: employee.id, password: 'temporary' })
  await deliver()
  assert.equal((await db.transaction((q) => q('select token from webpush_clients'))).length, 0)
  await a('state', undefined, 401)
  await a('login', { login: 'minh', password: 'temporary' })
  assert.equal((await a('state')).records, undefined)
  await a('punch', { finish: true }, 400)
  await a('password', { current: 'temporary', password })
  const task = {
    kind: 'marketing_tasks',
    owner: employee.id,
    data: {
      at: '2026-06-01',
      name: 'Khai trương',
      description: 'Video',
      platform: 'TikTok',
      format: 'Video',
      status: 'Hoàn thành',
      views: 700,
      interactions: 83,
      leads: 7,
      cost: 60000,
    },
  }
  await a('record', task, 400)
  await admin('record', { ...task, data: { ...task.data, photo: image } }, 400)
  await b('record', task, 400)
  const campaign = await marketer('record', { ...task, data: { ...task.data, note: 'Chung phòng' } })
  const shared = (await colleague('state')).records.find((r: any) => r.kind === 'marketing_tasks' && r.id === campaign.id)
  assert.equal(shared.data.note, 'Chung phòng')
  assert.notEqual(shared.owner, employee.id)
  await colleague('record', { ...task, id: campaign.id, version: 1, data: { ...task.data, name: 'Cùng sửa' } })
  const nextCampaign = await colleague('record', task)
  const ads = (await marketer('state')).records.filter((r: any) => r.kind === 'marketing_tasks')
  assert.ok(ads.some((r: any) => r.id === nextCampaign.id))
  assert.ok(ads.some((r: any) => r.id === campaign.id && r.data.name === 'Cùng sửa'))
  await admin('record', task)
  assert.ok(!(await a('state')).records.some((r: any) => r.kind === 'marketing_tasks'))
  assert.ok(!(await b('state')).records.some((r: any) => r.kind === 'marketing_tasks'))
  await a('record', { ...task, id: campaign.id, version: 2 }, 400)
  await db.transaction(async (q) => {
    await member(q, employee.id)
    assert.deepEqual(await q('select id from repair_orders'), [])
    assert.deepEqual(await q('select id from marketing_tasks'), [])
    assert.deepEqual(await q("update repair_orders set data='{}' returning id"), [])
  })
  // A department transfer revokes shared access on the next request, even for the creator.
  await admin('profile', { ...profile, id: job.owner, dept: 'Marketing' })
  const moved = (await b('state')).records
  assert.ok(!moved.some((r: any) => r.kind === 'repair_orders'))
  assert.ok(moved.some((r: any) => r.kind === 'marketing_tasks' && r.id === campaign.id))
  assert.ok(moved.some((r: any) => r.kind === 'sales' && r.owner === job.owner))
  await b('record', { ...repairInput, id: repair.id, version: 3 }, 400)
  await b('archive', { kind: 'repair_orders', id: repair.id, value: true }, 400)
  await admin('profile', { ...profile, id: job.owner, dept: 'Kỹ thuật' })
  const purchase = {
    kind: 'purchases',
    data: {
      name: data.name,
      imei: 'TM01',
      condition: 'Xước viền',
      payment: data.payment,
      price: 5000000,
    },
  }
  await a('record', { ...purchase, data: { ...purchase.data, photo: image } }, 400)
  const bought = await a('record', purchase)
  const saved = (await a('state')).records.find((r: any) => r.kind === 'purchases' && r.id === bought.id)
  assert.equal(saved.data.condition, purchase.data.condition)
  const draft = {
    name: data.name,
    imei: 'TM-CHUA-THANH-TOAN',
    condition: purchase.data.condition,
    price: purchase.data.price,
  }
  await a('record', { ...purchase, data: { ...draft, payment: 'Thẻ' } }, 400)
  const partial = await a('record', { ...purchase, data: draft })
  const pending = (await a('state')).records.find((r: any) => r.kind === 'purchases' && r.id === partial.id)
  assert.equal(pending.data.payment, undefined)
  const edit = { ...purchase, id: partial.id, version: pending.version }
  await a('record', { ...edit, data: { ...draft, payment: 'Chuyển khoản' } })
  await a('record', { ...edit, version: 2, data: { ...draft, payment: '' } })
  const visiblePurchases = async () =>
    (await a('state')).records.filter((r: any) => r.kind === 'purchases')
  assert.equal((await visiblePurchases()).find((r: any) => r.id === partial.id).data.payment, undefined)
  const archivePurchase = { kind: 'purchases', id: partial.id, value: true }
  await b('archive', archivePurchase, 400)
  await a('confirm', archivePurchase, 400)
  await a('archive', archivePurchase)
  await a('archive', { ...archivePurchase, value: false }, 400)
  await a('archive', { ...archivePurchase, id: bought.id })
  assert.equal((await visiblePurchases()).length, 0)
  await admin('archive', { ...archivePurchase, value: false })
  assert.equal((await visiblePurchases()).length, 1)
  await a('archive', { kind: 'profiles', id: employee.id, value: true }, 400)
  for (const user of [b, marketer, admin]) {
    await user('record', purchase)
    await user('record', { kind: 'sales', data: { ...data, imei: 'MONTHLY' } })
  }
  for (const user of [b, marketer]) {
    const state = await user('state')
    const trades = state.records.filter((r: any) => ['sales', 'purchases'].includes(r.kind))
    assert.ok(trades.some((r: any) => r.kind === 'sales'))
    assert.ok(trades.some((r: any) => r.kind === 'purchases'))
    assert.ok(trades.every((r: any) => r.owner === state.me.id))
  }
  await b('record', { ...purchase, id: partial.id, version: 5 }, 400)
  await db.transaction((q) =>
    q("update sales set data=jsonb_set(data,'{at}',to_jsonb('2020-01-05T12:00'::text)) where data->>'imei'='MONTHLY' and owner=2"),
  )
  const monthlySale = { kind: 'sales', data: { ...data, imei: 'MONTHLY' } }
  await b('record', monthlySale)
  await b('record', monthlySale, 400)
  assert.equal((await b('state')).records.filter((r: any) => r.kind === 'sales' && r.data.imei === 'MONTHLY').length, 2)
  await admin('archive', { kind: 'sales', id: row.id, value: true })
  assert.equal((await a('state')).records.filter((r: any) => r.kind === 'sales').length, 0)
  await admin('archive', { kind: 'sales', id: row.id, value: false })
  assert.equal((await a('state')).records.filter((r: any) => r.kind === 'sales').length, 1)
  await admin('employee', { ...staff, username: 'binh', phone: '0980000005' })
  const newEmployee = client()
  await newEmployee('login', { login: 'binh', password })
  assert.equal((await newEmployee('state')).me.forced, true)
  await newEmployee('password', { current: password, password: 'test-change-123' })
  await newEmployee('record', { kind: 'sales', data: { ...data, imei: 'SECOND' } })
  const current = 'test-change-123'
  const profileEdit = { name: 'Nguyễn Văn Bình', phone: '0980000013', current }
  await newEmployee('personal-info', { ...profileEdit, role: 'admin' }, 400)
  await newEmployee('personal-info', { ...profileEdit, id: employee.id }, 400)
  await newEmployee('personal-info', { ...profileEdit, current: 'test-not-current' }, 400)
  await newEmployee('personal-info', { ...profileEdit, phone: staff.phone }, 400)
  await newEmployee('personal-info', { ...profileEdit, avatar: image })
  await newEmployee('personal-info', profileEdit)
  const changed = await newEmployee('state')
  assert.equal(changed.me.name, profileEdit.name)
  assert.equal(changed.me.phone, profileEdit.phone)
  assert.equal(changed.me.avatar, image)
  assert.equal(changed.me.role, 'employee')
  await newEmployee('recovery-code', { current }, 400)
  await a('push-off', {})
  await admin('push-on', subscription)
  await newEmployee('forgot', { login: profileEdit.phone })
  await deliver()
  const forgot = (await admin('state')).notifications.find((n: any) => n.id === pushed.at(-1)?.id)
  assert.match(forgot.message, /mật khẩu/)
  assert.equal(pushed.at(-1)?.body, 'Văn Bình ⦁ ' + forgot.message)
  await admin('push-off', {})
  // Simulate the previous deployment on the isolated, populated in-memory database.
  const prior = await admin('state')
  assert.ok(prior.records.length && prior.logs.length)
  // Simulate an installation that used to assign the default shift to every profile.
  await db.transaction(async (q) => {
    await q('alter table pd.profiles add column shift int default 1')
    await q('alter table pd.attendance add column shift text')
    await q("update pd.attendance set shift='Ca cũ'")
  })
  await db.migrate()
  await db.transaction(async (q) => {
    const [column] = await q(`select column_default from information_schema.columns
      where table_schema='pd' and table_name='profiles' and column_name='shift'`)
    assert.equal(column.column_default, null)
    const [old] = await q('select shift from pd.attendance limit 1')
    assert.equal(old.shift, 'Ca cũ')
  })
  await db.transaction((q) => q('alter table pd.admin_recovery rename to test_unused_recovery'))
  await db.migrate()
  const upgraded = await admin('state')
  assert.deepEqual(upgraded.records, prior.records)
  assert.deepEqual(upgraded.logs, prior.logs)
  assert.deepEqual(upgraded.people, prior.people)
  assert.deepEqual(upgraded.attendance, prior.attendance)
  assert.deepEqual(upgraded.notifications, prior.notifications)
  assert.deepEqual(upgraded.requests, prior.requests)
  const initial = await admin('state')
  await admin('personal-info', { current: password, name: 'Phạm Quản Lý', phone: initial.me.phone })
  await admin('recovery-code', { current: 'bad-password' }, 400)
  const stale = await admin('recovery-code', { current: password })
  const issued = await admin('recovery-code', { current: password })
  assert.notEqual(issued.code, stale.code)
  const guest = client()
  const reset = { login: 'admin', password: 'admin-test-new', code: issued.code }
  await guest('recover-admin', { ...reset, code: stale.code }, 400)
  await guest('recover-admin', { ...reset, login: profileEdit.phone }, 400)
  await guest('recover-admin', { ...reset, code: 'invalid-code' }, 400)
  await guest('recover-admin', { ...reset, password: 'short' }, 400)
  const oldAdmin = client()
  await oldAdmin('login', { login: 'admin', password })
  const before = await admin('state')
  await db.migrate()
  await guest('recover-admin', reset)
  await admin('state', undefined, 401)
  await oldAdmin('state', undefined, 401)
  await guest('recover-admin', reset, 400)
  await admin('login', { login: 'admin', password }, 400)
  await admin('login', { login: 'admin', password: reset.password })
  const after = await admin('state')
  assert.equal(after.me.name, 'Phạm Quản Lý')
  assert.equal(after.me.id, initial.me.id)
  assert.deepEqual(after.records, before.records)
  assert.deepEqual(after.attendance, before.attendance)
  assert.deepEqual(after.logs.slice(1, 5), before.logs.slice(0, 4))
  assert.ok(!JSON.stringify(after).includes(issued.code))
  await admin('profile', { ...profile, state: 2 })
  await a('state', undefined, 401)
})
