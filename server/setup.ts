import { readFileSync } from 'node:fs'
import { addUser, check, type DB, type Query } from './db.ts'

export async function createAdmin(q: Query, env: NodeJS.ProcessEnv) {
  check(
    env.ADMIN_USER && env.ADMIN_PHONE && env.ADMIN_PASSWORD,
    'Cần ADMIN_USER, ADMIN_PHONE và ADMIN_PASSWORD.',
  )
  await q('lock table profiles in share row exclusive mode')
  check(!(await q("select id from profiles where role='admin'")).length, 'Đã có quản trị viên.')
  const admin = await addUser(
    q,
    {
      name: env.ADMIN_NAME || 'Quản trị viên',
      username: env.ADMIN_USER,
      phone: env.ADMIN_PHONE,
      password: env.ADMIN_PASSWORD,
      dept: 'Bán hàng',
    },
    1,
    true,
  )
  await q("insert into audit_logs(owner,message,target) values($1,'Khởi tạo quản trị viên','account')", [
    admin.id,
  ])
}

// Serialize first-time setup when two deployments overlap.
export async function prepareStore(db: DB, env: NodeJS.ProcessEnv) {
  await db.transaction(async (q) => {
    await q('select pg_advisory_xact_lock(728461, 1)')
    const [existing] = await q("select to_regnamespace('pd') as schema")
    if (!existing.schema) {
      check(
        env.ADMIN_USER && env.ADMIN_PHONE && env.ADMIN_PASSWORD,
        'Cơ sở dữ liệu mới. Cần ADMIN_USER, ADMIN_PHONE và ADMIN_PASSWORD để khởi tạo.',
      )
      await q(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
      await createAdmin(q, env)
      return
    }
    const [schema] = await q(
      "select to_regclass('pd.profiles') as profiles, to_regclass('pd.sessions') as sessions",
    )
    check(schema.profiles && schema.sessions, 'Lược đồ pd chưa đầy đủ. Hãy kiểm tra DATABASE_URL.')
    const admins = await q("select id from profiles where role='admin' and not deleted")
    if (!admins.length) await createAdmin(q, env)
    await q('set local role pd_member')
    await q('select id, tech from profiles limit 0')
  })
}
