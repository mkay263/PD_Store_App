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
import { statuses, marks } from '../shared/model.ts'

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
  const staff = { name: 'Minh An', username: 'minh', phone: '0900000001', dept: 'Bán hàng', password }
  const firstAdmin = { ADMIN_USER: 'admin', ADMIN_PHONE: '0900000000', ADMIN_PASSWORD: password }
  await prepareStore(db, firstAdmin)
  await prepareStore(db, {})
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
  let pushed = 0
  const deliver = pushDelivery(db, renderOrigin, async (sub) => {
    assert.equal(sub.endpoint, subscription.endpoint)
    pushed++
    return { statusCode: 201, body: '', headers: {} }
  })
  await deliver()
  await deliver()
  assert.equal(pushed, 1)
  await admin('push-off', {})
  assert.equal((await admin('push-key', {})).enabled, false)
  const first = await admin('state')
  const employee = first.people.find((p: any) => p.username === 'minh')
  assert.equal(employee.role, 'employee')
  assert.equal(employee.state, 0)
  const profile = {
    id: employee.id,
    state: 1,
    tech: false,
    name: staff.name,
    dept: staff.dept,
    shift: 1,
  }
  await admin('profile', profile)
  await admin('profile', { ...profile, id: 2, dept: 'Kỹ thuật', tech: true })
  await a('login', { login: staff.phone, password })
  await b('login', { login: 'tech', password })
  await a('profile', { ...profile, role: 'admin' }, 400)
  await a('shift', { name: 'abc', start: '08:00', finish: '17:00' }, 400)
  await a('punch', { finish: false, start: '01:23' })
  await a('punch', { finish: false }, 400)
  const other = await b('state')
  assert.equal(other.attendance.length, 0)
  assert(!other.people.some((p: any) => p.phone || p.password))
  const data = {
    at: '2026-06-01T10:00',
    name: 'iPhone 15',
    condition: 'Mới',
    imei: 'AB123',
    qty: 1,
    price: 10000000,
    payment: 'Tiền mặt',
    customer: 'Bảo mật',
  }
  const image = 'data:image/jpeg;base64,YWJj'
  const sale = { kind: 'sales', owner: 2, data }
  await a('record', { ...sale, data: { ...data, photo: image } }, 400)
  const row = await a('record', sale)
  await a('record', sale, 400)
  assert.equal((await a('state')).records[0].data.photo, undefined)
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
  const record = (await b('state')).records[0]
  assert.equal(record.data.photo, undefined)
  assert.equal(record.owner, employee.id)
  assert.equal(record.data.customer, undefined)
  assert.equal((await a('state')).records[0].data.customer, data.customer)
  const update = { ...sale, id: row.id, version: 1 }
  await b('record', update, 400)
  await b('archive', { kind: 'sales', id: row.id, value: true }, 400)
  await a('record', { ...update, data: { ...data, photo: image } }, 400)
  await a('record', update)
  assert.equal(await a(photo.slice(5)), 'abc')
  await a('push-on', subscription)
  await admin('confirm', { kind: 'sales', id: row.id, value: true })
  await deliver()
  assert.equal(pushed, 2)
  await a('record', { ...update, version: 3 }, 400)
  await a('request', { kind: 'sales', id: row.id, data: { note: 'Điều chỉnh giá' } })
  const req = (await admin('state')).requests[0]
  await admin('review', { id: req.id, approve: true })
  await a('record', { ...update, version: 4 })
  await db.transaction(async (q) => {
    await member(q, 2)
    assert.deepEqual(await q('select data from private_details'), [])
    assert.deepEqual(await q("update sales set data='{}' returning id"), [])
  })
  const repairInput = {
    kind: 'repair_orders',
    data: {
      at: data.at,
      name: data.name,
      imei: data.imei,
      condition: data.condition,
      customer: 'Khách',
      phone: staff.phone,
      fault: 'Loa',
      tech: 2,
      status: statuses[0],
    },
  }
  await a('record', { ...repairInput, data: { ...repairInput.data, before: image } }, 400)
  const repair = await a('record', repairInput)
  const progress = { kind: 'repair_orders', id: repair.id, version: 1, data: { status: statuses[2] } }
  await b('record', { ...progress, data: { ...progress.data, name: 'Máy khác' } }, 400)
  await b('record', { ...progress, data: { ...progress.data, after: image } }, 400)
  await b('record', progress)
  const job = (await a('state')).records.find((r: any) => r.kind === 'repair_orders')
  assert.equal(job.data.customer, 'Khách')
  assert.equal(job.data.status, statuses[2])
  assert.equal(job.data.after, undefined)
  await b('record', { ...progress, version: 2, data: { status: statuses[7], returned: '2026-06-01' } })
  const updates = await db.transaction((q) =>
    q('select status from repair_updates where ref=$1 order by id', [repair.id]),
  )
  assert.deepEqual(updates.map((u) => u.status), [statuses[0], statuses[2], statuses[7]])
  await a('request', {
    kind: 'attendance',
    data: { day: '2025-01-02', start: '08:00', finish: '17:00', mark: marks[0], note: 'Quên chấm' },
  })
  const request = (await admin('state')).requests[0]
  await admin('review', { id: request.id, approve: true })
  assert.ok((await a('state')).attendance.some((r: any) => r.day === '2025-01-02'))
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
  const campaign = await admin('record', task)
  assert.ok(
    (await a('state')).records.find((r: any) => r.kind === 'marketing_tasks' && r.id === campaign.id),
  )
  await a('record', { ...task, id: campaign.id, version: 1 }, 400)
  const purchase = {
    kind: 'purchases',
    data: {
      at: data.at,
      name: data.name,
      imei: 'TM01',
      condition: 'Tốt',
      functionality: 'Tốt',
      qty: 1,
      price: 5000000,
    },
  }
  await a('record', { ...purchase, data: { ...purchase.data, photo: image } }, 400)
  await a('record', purchase)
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
  await admin('profile', { ...profile, state: 2 })
  await a('state', undefined, 401)
})
