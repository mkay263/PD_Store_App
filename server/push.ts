import { deviceKinds, noticeSeparator, noticeText, recordMessage, shortName } from '../shared/model.ts'
import * as webpush from 'web-push'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { check, type DB, type Query } from './db.ts'

export async function setupPush(db: DB) {
  await db.transaction(async (q) => {
    await q('select pg_advisory_xact_lock(728461,2)')
    const [table] = await q("select to_regclass('pd.webpush_jobs') as jobs")
    if (!table.jobs) {
      const sql = readFileSync(new URL('./push.sql', import.meta.url), 'utf8')
      // Execute DDL as one block, including on embedded PostgreSQL.
      await q('do $deploy$ begin ' + sql + ' end $deploy$;')
    }
    const [keys] = await q('select public_key from webpush_keys')
    if (!keys) {
      const pair = webpush.generateVAPIDKeys()
      await q('insert into webpush_keys(public_key,private_key) values($1,$2)', [
        pair.publicKey,
        pair.privateKey,
      ])
    }
  })
}

const subscription = z.object({
  endpoint: z.string().max(2048).url(),
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{87}$/), auth: z.string().regex(/^[\w-]{22}$/) }),
})
export async function configurePush(q: Query, token: string, action: string, input: unknown) {
  const [pair] = await q('select public_key from webpush_keys')
  if (action === 'push-key') {
    const clients = await q('select 1 from webpush_clients where token=$1', [token])
    return { publicKey: pair.public_key, enabled: clients.length > 0 }
  }
  if (action === 'push-test') {
    const rows = await q(
      `insert into notifications(recipient,owner,message,target)
 select distinct s.owner,s.owner,$2,'notifications' from sessions s join webpush_clients c using(token) where s.token=$1 returning id`,
      [token, '[Thử] ' + recordMessage('Tạo', 'sales', 0, { name: 'iPhone 15', price: 10000000 })],
    )
    check(rows.length, 'Hãy bật thông báo trên máy này trước.')
    return { ok: true }
  }
  if (action === 'push-off') {
    await q('delete from webpush_clients where token=$1', [token])
    return { ok: true }
  }
  const { endpoint, keys } = subscription.parse(input)
  const url = new URL(endpoint)
  check(
    url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      (/^([a-z0-9-]+\.)*push\.apple\.com$/.test(url.hostname) ||
        ['fcm.googleapis.com', 'updates.push.services.mozilla.com'].includes(url.hostname) ||
        url.hostname.endsWith('.notify.windows.com')),
    'Dịch vụ thông báo không được hỗ trợ.',
  )
  await q('delete from webpush_clients where token=$1 or endpoint=$2', [token, endpoint])
  await q('insert into webpush_clients(token,endpoint,keys) values($1,$2,$3)', [token, endpoint, keys])
  return { ok: true }
}

export function pushDelivery(db: DB, origin: string, send = webpush.sendNotification) {
  let busy = false
  return async function drain() {
    if (busy) return
    busy = true
    try {
      while (true) {
        const jobs = await db.transaction(async (q) => {
          await q(
            'delete from webpush_jobs where (attempts>=4 and due<=now()) or exists(select 1 from notifications n where n.id=webpush_jobs.notice and n.seen)',
          )
          await q(
            'delete from webpush_clients where token in (select token from sessions where expires<=now())',
          )
          return q(`with batch as (
 select j.endpoint,j.notice,author.name,n.message,n.target from webpush_jobs j join webpush_clients c using(endpoint)
 join sessions s on s.token=c.token join notifications n on n.id=j.notice and n.recipient=s.owner
 join profiles author on author.id=n.owner
 join profiles p on p.id=s.owner and p.state=1 and not p.deleted and not p.forced
 where j.due<=now() and s.expires>now() order by j.notice limit 8 for update of j skip locked
 )
 update webpush_jobs j set attempts=attempts+1,due=now()+interval '1 minute'
 from batch b,webpush_clients c,webpush_keys k
 where j.notice=b.notice and j.endpoint=b.endpoint and c.endpoint=j.endpoint
 returning j.endpoint,j.notice,c.keys,k.public_key,k.private_key,b.name,b.message,b.target`)
        })
        if (!jobs.length) break
        await Promise.all(
          jobs.map(async (job) => {
            try {
              await send(
                { endpoint: job.endpoint, keys: job.keys },
                JSON.stringify({
                  id: job.notice,
                  body: job.target === 'notifications' || deviceKinds.some((kind) => job.target.startsWith(kind + '/'))
                    ? shortName(job.name) + noticeSeparator + noticeText(job.message, job.target)
                    : undefined,
                }),
                {
                  TTL: 600,
                  timeout: 8000,
                  vapidDetails: {
                    subject: origin,
                    privateKey: job.private_key,
                    publicKey: job.public_key,
                  },
                },
              )
            } catch (e: any) {
              if (e.statusCode === 404 || e.statusCode === 410)
                await db.transaction((q) =>
                  q('delete from webpush_clients where endpoint=$1', [job.endpoint]),
                )
              else console.warn('Chờ gửi lại thông báo', e.statusCode || 'offline')
              return
            }
            await db.transaction((q) =>
              q('delete from webpush_jobs where endpoint=$1 and notice=$2', [job.endpoint, job.notice]),
            )
          }),
        )
      }
    } catch (e: any) {
      console.error('Lỗi đồng bộ thông báo', e.code || e.name)
    } finally {
      busy = false
    }
  }
}
