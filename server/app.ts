import { configurePush } from './push.ts'
import express, { type Response } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { account, addUser, check, hash, image, password, tokenKey, verify, type DB, type Query } from './db.ts'
import {
  adjust,
  correction,
  event,
  id,
  member,
  publicProfile,
  punch,
  saveRecord,
  shift,
  snapshot,
} from './work.ts'
import { recordMessage, shortName, kinds, contactFor, personalTrade, deviceKinds, departments, states, type Profile } from '../shared/model.ts'
const bool = z.boolean()
const personalInfo = account.pick({ name: true, phone: true, avatar: true }).extend({
  current: password,
}).strict()
async function act(q: Query, me: Profile, path: string, b: any) {
  const admin = me.role === 'admin'
  const uid = me.id
  if (path === 'password') {
    const [old] = await q('select password from profiles where id=$1', [uid])
    check(await verify(password.parse(b.current), old.password), 'Mật khẩu hiện tại chưa đúng.')
    const next = password.parse(b.password)
    check(next !== b.current, 'Hãy chọn mật khẩu mới.')
    await q('update profiles set password=$1,forced=false where id=$2', [await hash(next), uid])
    await q('delete from sessions where owner=$1 and token<>$2', [uid, b.token])
    return event(q, uid, 'Đổi mật khẩu', 'account')
  }
  check(!me.forced, 'Cần đổi mật khẩu.')
  if (path === 'personal-info' || path === 'recovery-code') {
    if (path === 'recovery-code') check(admin)
    const [old] = await q('select password from profiles where id=$1', [uid])
    check(await verify(password.parse(b.current), old.password), 'Mật khẩu hiện tại chưa đúng.')
    if (path === 'recovery-code') {
      const code = randomBytes(16).toString('hex').toUpperCase()
      await q(
        `insert into admin_recovery(owner,digest) values($1,$2)
         on conflict(owner) do update set digest=excluded.digest`,
        [uid, tokenKey(code)],
      )
      await event(q, uid, 'Tạo mã khôi phục Admin', 'account')
      return { code: code.match(/.{4}/g)!.join('-') }
    }
    const info = personalInfo.parse(b)
    if (info.avatar) image(info.avatar)
    await q('update profiles set name=$1,phone=$2,avatar=coalesce($3,avatar) where id=$4',
      [info.name, info.phone, info.avatar || null, uid])
    return event(q, uid, 'Cập nhật thông tin cá nhân', 'account')
  }
  if (path === 'record') return saveRecord(q, me, b)
  if (path === 'punch') {
    check(!admin, 'Chỉ nhân viên mới được chấm công vào làm.')
    check(!b.finish, 'Chỉ hỗ trợ chấm công vào làm.')
    return punch(q, me)
  }
  if (path === 'clear-notifications') {
    const through = id.parse(b.through)
    await q('delete from notifications where recipient=$1 and id<=$2', [uid, through])
    return
  }
  if (path === 'read') {
    await q('update notifications set seen=true where recipient=$1 and ($2::int is null or id=$2)', [
      uid,
      id.optional().parse(b.id),
    ])
    return
  }
  if (path === 'request') {
    const attendance = b.kind === 'attendance'
    const data = attendance
      ? correction.parse(b.data)
      : { note: z.string().trim().min(1).max(500).parse(b.data.note) }
    let target = 'attendance/' + ('day' in data ? data.day : '')
    if (!attendance) {
      const kind = z.enum(kinds).parse(b.kind)
      check(!contactFor(me, kind))
      const [row] = await q(`select * from ${kind} where id=$1 and confirmed and not deleted`, [
        id.parse(b.id),
      ])
      check(row && (!personalTrade(kind) || row.owner === uid))
      target = kind + '/' + row.id
    }
    await member(q, uid)
    await q('insert into requests(owner,kind,target,data) values($1,$2,$3,$4)', [
      uid,
      attendance ? 'attendance' : 'edit',
      target,
      data,
    ])
    await q('reset role')
    return event(
      q,
      uid,
      attendance ? 'Yêu cầu điều chỉnh chấm công' : 'Yêu cầu sửa ' + target,
      'requests',
    )
  }
  if (path === 'archive' || path === 'confirm') {
    const kind = z.enum([...kinds, 'attendance', 'profiles']).parse(b.kind)
    const ref = id.parse(b.id)
    const active = bool.parse(b.value)
    const confirmation = path === 'confirm'
    const record = kinds.some((k) => k === kind)
    check(!confirmation || record)
    if (!admin) check(!confirmation && active && deviceKinds.some((k) => k === kind) && !contactFor(me, kind))
    const changes = confirmation ? 'confirmed=$1' : 'deleted=$1'
    const params = admin ? [active, ref] : [active, ref, uid]
    const [row] = await q(
      `update ${kind} set ${changes}${record ? ',version=version+1' : ''}
       where id=$2 ${kind === 'profiles' ? "and role='employee'" : ''}
       ${admin ? '' : 'and owner=$3 and not deleted'} returning *`,
      params,
    )
    check(row)
    if (kind === 'profiles') await q('delete from sessions where owner=$1', [ref])
    const label = confirmation ? (active ? 'Xác nhận' : 'Mở khóa') : active ? 'Xóa' : 'Khôi phục'
    return event(
      q,
      uid,
      kind === 'profiles' || kind === 'attendance'
        ? label + ' ' + (row.name ? shortName(row.name) : 'chấm công #' + ref)
        : recordMessage(label, kind, ref, row.data),
      (kind === 'profiles' ? 'staff' : kind) + '/' + ref,
      row.owner || ref,
    )
  }
  check(admin)
  if (path === 'employee') {
    const p = await addUser(q, b, 1)
    await q('update profiles set forced=true where id=$1', [p.id])
    return event(q, uid, 'Thêm nhân viên ' + shortName(p.name), 'staff/' + p.id)
  }
  if (path === 'profile') {
    const p = z
      .object({
        id,
        name: z.string().trim().min(2).max(80),
        dept: z.enum(departments),
        state: z.number().int().min(0).max(2),
        tech: bool,
        shift: id,
      })
      .strict()
      .parse(b)
    const [row] = await q(
      "update profiles set name=$1,dept=$2,state=$3,tech=$4,shift=$5 where id=$6 and role='employee' and not deleted returning id",
      [p.name, p.dept, p.state, p.tech && p.dept === 'Kỹ thuật', p.shift, p.id],
    )
    check(row)
    if (p.state !== 1) await q('delete from sessions where owner=$1', [p.id])
    return event(q, uid, shortName(p.name) + ' ⦁ ' + states[p.state] + ' ⦁ ' + p.dept, 'staff/' + p.id, p.id)
  }
  if (path === 'reset') {
    const [p] = await q(
      "update profiles set password=$1,forced=true where id=$2 and role='employee' and not deleted returning name",
      [await hash(password.parse(b.password)), id.parse(b.id)],
    )
    check(p)
    await q('delete from sessions where owner=$1', [b.id])
    await q(
      "update requests set state='Đã duyệt' where kind='password' and owner=$1 and state='Chờ duyệt'",
      [b.id],
    )
    return event(q, uid, 'Cấp mật khẩu tạm cho ' + shortName(p.name), 'account', b.id)
  }
  if (path === 'shift') {
    const s = shift.parse(b)
    if (b.id)
      await q('update work_shifts set name=$1,start=$2,finish=$3 where id=$4', [
        s.name,
        s.start,
        s.finish,
        id.parse(b.id),
      ])
    else
      await q('insert into work_shifts(name,start,finish) values($1,$2,$3)', [s.name, s.start, s.finish])
    return event(q, uid, 'Thiết lập ca ' + s.name, 'settings')
  }
  if (path === 'adjust') {
    const target = await adjust(q, id.parse(b.owner), b.data)
    return event(q, uid, 'Cập nhật chấm công', target, b.owner)
  }
  if (path === 'review') {
    const state = bool.parse(b.approve) ? 'Đã duyệt' : 'Từ chối'
    const [r] = await q("update requests set state=$1 where id=$2 and state='Chờ duyệt' returning *", [
      state,
      id.parse(b.id),
    ])
    check(r, 'Yêu cầu đã được xử lý.')
    let target = r.target
    if (b.approve) {
      check(r.kind !== 'password', 'Hãy cấp mật khẩu tạm.')
      if (r.kind === 'attendance') target = await adjust(q, r.owner, r.data)
      else {
        const [kind, ref] = target.split('/')
        z.enum(kinds).parse(kind)
        check(
          (
            await q(
              `update ${kind} set confirmed=false,version=version+1 where id=$1 and not deleted returning id`,
              [ref],
            )
          ).length,
          'Bản ghi đã bị xóa.',
        )
      }
    }
    return event(q, uid, state + ' yêu cầu #' + r.id, target, r.owner)
  }
  check(false, 'Thao tác không hợp lệ.')
}
export function appFor(
  db: DB,
  production = false,
  origin = process.env.APP_ORIGIN || (production ? process.env.RENDER_EXTERNAL_URL : undefined),
) {
  const app = express()
  app.use(
    helmet({
      contentSecurityPolicy: production ? { directives: { 'upgrade-insecure-requests': null } } : false,
      strictTransportSecurity: production,
    }),
  )
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (
      req.method === 'POST' &&
      (!req.is('application/json') ||
        (req.headers.origin &&
          req.headers.origin !== (origin || req.protocol + '://' + req.headers.host)))
    )
      return res.sendStatus(403)
    next()
  })
  app.use(
    '/api/recover-admin',
    rateLimit({ windowMs: 600000, limit: 10, message: { error: 'Vui lòng thử lại sau 10 phút.' } }),
  )
  app.use(
    ['/api/recovery-code', '/api/personal-info'],
    rateLimit({ windowMs: 600000, limit: 12, message: { error: 'Vui lòng thử lại sau 10 phút.' } }),
  )
  app.use(
    ['/api/login', '/api/register', '/api/forgot'],
    rateLimit({ windowMs: 600000, limit: 30, message: { error: 'Vui lòng thử lại sau 10 phút.' } }),
  )
  app.use(express.json({ limit: '5mb' }))
  let revision = randomUUID()
  const streams = new Set<Response>()
  function publish() {
    revision = randomUUID()
    for (const stream of streams) stream.write('data: ' + revision + '\n\n')
  }
  function subscribe(res: Response) {
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
    streams.add(res)
    res.write('data: ' + revision + '\n\n')
    const timer = setInterval(() => res.write(': keepalive\n\n'), 20000)
    res.on('close', () => {
      clearInterval(timer)
      streams.delete(res)
    })
  }
  app.all('/api/:action', async (req, res) => {
    const path = req.params.action
    const input = req.body ?? {}
    const key = tokenKey(req.headers.cookie?.match(/(?:^|; *)pd_session=([a-f0-9]+)/)?.[1] || '')
    try {
      const result = await db.transaction(async (q) => {
        check(
          req.method === (['state', 'events', 'photo'].includes(path) ? 'GET' : 'POST'),
          'Phương thức không hợp lệ.',
        )
        if (path === 'register') {
          const user = await addUser(q, input)
          return event(q, user.id, 'Đăng ký tài khoản', 'staff/' + user.id)
        }
        if (path === 'login' || path === 'forgot' || path === 'recover-admin') {
          const login = z.string().trim().toLowerCase().min(1).max(50).parse(input.login)
          const [p] = await q(
            'select * from profiles where (username=$1 or phone=$1) and not deleted for update',
            [login],
          )
          if (path === 'recover-admin') {
            const code = z.string().max(80).parse(input.code).replace(/[-\s]/g, '').toUpperCase()
            const next = password.parse(input.password)
            const [used] = await q(
              'delete from admin_recovery where owner=$1 and digest=$2 returning owner',
              [p?.role === 'admin' && p.state === 1 ? p.id : null, tokenKey(code)],
            )
            check(used, 'Tài khoản hoặc mã khôi phục chưa đúng, hoặc mã đã được sử dụng.')
            await q('update profiles set password=$1,forced=false where id=$2', [await hash(next), p.id])
            await q('delete from sessions where owner=$1', [p.id])
            await q("select set_config('pd.uid',$1,true)", [String(p.id)])
            return event(q, p.id, 'Đặt lại mật khẩu bằng mã khôi phục', 'account')
          }
          if (path === 'forgot') {
            if (p && p.role === 'employee' && p.state === 1) {
              const rows = await q(
                "insert into requests(owner,kind,target,data) values($1,'password','account','{}') on conflict do nothing returning id",
                [p.id],
              )
              if (rows.length) await event(q, p.id, 'Yêu cầu cấp lại mật khẩu', 'requests')
            }
            return
          }
          const pass = password.parse(input.password)
          const match = await verify(pass, p?.password || '0'.repeat(32) + ':' + '0'.repeat(128))
          check(p && match, 'Tên đăng nhập hoặc mật khẩu không đúng.')
          check(
            p.state === 1,
            p.state === 0 ? 'Tài khoản đang chờ quản trị viên phê duyệt.' : 'Tài khoản đã bị khóa.',
          )
          const token = randomBytes(32).toString('hex')
          const ttl = input.remember === true ? 2592000 : 43200
          await q('delete from sessions where expires<now() or token=$1', [key])
          await q("select set_config('pd.uid',$1,true)", [String(p.id)])
          await q(
            "insert into sessions(token,owner,expires) values($1,$2,now()+$3*interval '1 second')",
            [tokenKey(token), p.id, ttl],
          )
          res.cookie('pd_session', token, {
            httpOnly: true,
            sameSite: 'strict',
            secure: production,
            maxAge: ttl * 1000,
          })
          return
        }
        if (path === 'logout') {
          await q('delete from sessions where token=$1', [key])
          res.clearCookie('pd_session')
          return
        }
        const [me] = await q(
          `select ${publicProfile} from profiles where id=(select owner from sessions where token=$1 and expires>now()) and state=1 and not deleted ${['password', 'personal-info', 'recovery-code'].includes(path) ? 'for update' : 'for share'}`,
          [key],
        )
        if (!me) return null
        await q("select set_config('pd.uid',$1,true)", [String(me.id)])
        if (['push-key', 'push-on', 'push-off', 'push-test'].includes(path)) {
          check(!me.forced)
          return configurePush(q, key, path, input)
        }
        if (path === 'events') return true
        if (path === 'photo') {
          check(!me.forced)
          const kind = z.enum(kinds).parse(req.query.kind)
          const ref = id.parse(Number(req.query.ref))
          check(!contactFor(me, kind))
          const field = z.string().parse(req.query.field)
          check(['photo', 'before', 'after'].includes(field))
          if (me.role !== 'admin') await member(q, me.id)
          const [image] = await q(
            `select p.data->>$1 as src from private_details p join ${kind} r on r.id=p.ref where p.kind=$2 and p.ref=$3 and not r.deleted`,
            [field, kind, ref],
          )
          check(image?.src?.startsWith('data:image/'))
          return image.src
        }
        if (path === 'state') {
          if (req.query.rev === revision) return { revision }
          const rev = revision
          if (me.role !== 'admin') await member(q, me.id)
          return { ...(await snapshot(q, me)), revision: rev }
        }
        return act(q, me, path, { ...input, ...(path === 'password' ? { token: key } : {}) })
      })
      if (result === null) return res.status(401).json({ error: 'Vui lòng đăng nhập lại.' })
      if (path === 'events') return subscribe(res)
      if (path === 'photo') {
        const [metadata, body] = String(result).split(',')
        return res.type(metadata.slice(5, -7)).send(Buffer.from(body, 'base64'))
      }
      if (!['state', 'login', 'push-on', 'push-off', 'push-key'].includes(path)) {
        publish()
        void app.locals.deliver?.()
      }
      res.json(result || { ok: true })
    } catch (error: any) {
      const errors: Record<string, string> = {
        '23505': 'Thông tin đã tồn tại hoặc yêu cầu đang chờ duyệt.',
        '42501': 'Bạn không có quyền thực hiện thao tác này.',
        '23503': 'Dữ liệu liên quan không hợp lệ.',
        '23514': 'Thời gian hoặc giá trị không hợp lệ.',
      }
      const invalid = error instanceof z.ZodError ? String(error.issues[0]?.path[0] || '') : ''
      const validation: Record<string, string> = {
        username: 'Tên đăng nhập cần 3–40 ký tự và bắt đầu bằng chữ cái.',
        phone: 'Số điện thoại cần 10 chữ số và bắt đầu bằng 0.',
        password: 'Mật khẩu cần từ 8 đến 128 ký tự.',
        name: 'Vui lòng nhập họ tên từ 2 đến 80 ký tự.',
        dept: 'Vui lòng chọn bộ phận.',
        note: 'Vui lòng nhập lý do.',
      }
      const message =
        error instanceof z.ZodError
          ? validation[invalid] || 'Kiểm tra lại dữ liệu và thời gian đã nhập.'
          : error.code
            ? errors[error.code]
            : error.constructor === Error
              ? error.message
              : null
      if (!message) console.error(error.code, error.name)
      res.status(message ? 400 : 500).json({ error: message || 'Không thể xử lý dữ liệu.' })
    }
  })
  app.use('/api', (_req, res) => res.sendStatus(404))
  return app
}
