import 'dotenv/config'
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import { departments } from '../shared/model.ts'
export type Query = (sql: string, args?: unknown[]) => Promise<any[]>
export function check(
  value: unknown,
  message = 'Bạn không có quyền thực hiện thao tác này.',
): asserts value {
  if (!value) throw new Error(message)
}
const derive = promisify(scrypt)
export async function hash(password: string, salt = randomBytes(16).toString('hex')) {
  const digest = (await derive(password, salt, 64)) as Buffer
  return salt + ':' + digest.toString('hex')
}
export async function verify(pass: string, encoded: string) {
  const candidate = await hash(pass, encoded.split(':')[0])
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(encoded))
}
export const tokenKey = (token: string) => createHash('sha256').update(token).digest('hex')
export const password = z.string().min(8).max(128)
export const phone = z
  .string()
  .trim()
  .regex(/^0\d{9}$/)
export const account = z
  .object({
    name: z.string().trim().min(2).max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9_.-]{2,39}$/),
    phone,
    password,
    dept: z.enum(departments),
    avatar: z.string().optional(),
  })
  .strict()
export function image(value: unknown) {
  check(
    typeof value === 'string' &&
      value.length < 1500000 &&
      /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(value),
    'Ảnh không hợp lệ hoặc vượt quá 1 MB.',
  )
}
export async function addUser(q: Query, input: unknown, state = 0, admin = false) {
  const d = account.parse(input)
  if (d.avatar) image(d.avatar)
  const [row] = await q(
    'insert into profiles(name,username,phone,dept,avatar,password,state,role) values($1,$2,$3,$4,$5,$6,$7,$8) returning id,name',
    [
      d.name,
      d.username,
      d.phone,
      d.dept,
      d.avatar,
      await hash(d.password),
      state,
      admin ? 'admin' : 'employee',
    ],
  )
  return row
}
// Supabase's shared pooler uses its own CA. Keep trust scoped to this connection.
export function postgresUrl(connection: string) {
  const uri = new URL(connection)
  if (!uri.hostname.endsWith('.pooler.supabase.com')) return connection
  uri.searchParams.set('sslmode', 'verify-full')
  if (!uri.searchParams.has('sslrootcert')) {
    uri.searchParams.set('sslrootcert', fileURLToPath(new URL('./supabase-ca.crt', import.meta.url)))
  }
  return uri.href
}

export async function database(path?: string) {
  const url = process.env.DATABASE_URL
  if (!path && process.argv.includes('--production')) check(url, 'Cần DATABASE_URL khi triển khai.')
  const pool =
    !path && url
      ? new pg.Pool({ connectionString: postgresUrl(url), max: 5, connectionTimeoutMillis: 15000 })
      : null
  pool?.on('error', (error) => console.error('PostgreSQL · kết nối rỗi bị ngắt:', error.name))
  const embedded = pool
    ? null
    : new (await import('@electric-sql/pglite')).PGlite(path || '.local/store')
  async function transaction<T>(work: (q: Query) => Promise<T>) {
    const run = async (client: any) => {
      const q: Query = async (sql, params = []) => (await client.query(sql, params)).rows
      await q('set local search_path=pd,pg_catalog')
      await q("set local timezone='Asia/Ho_Chi_Minh'")
      return work(q)
    }
    if (embedded) return embedded.transaction(run)
    const client = await pool!.connect()
    try {
      await client.query('BEGIN')
      const result = await run(client)
      await client.query('COMMIT')
      return result
    } catch (e) {
      await client.query('ROLLBACK')
      throw e
    } finally {
      client.release()
    }
  }
  async function migrate() {
    const exists = await transaction(async (q) => {
      const [row] = await q(`select to_regclass('pd.profiles') as profiles,
        to_regclass('pd.owner_sold_imei') as personal, to_regclass('pd.monthly_sold_imei') as monthly,
        to_regclass('pd.admin_recovery') as recovery,
        exists(select 1 from information_schema.columns where table_schema='pd'
          and table_name='profiles' and column_name='shift' and column_default is not null) as assigns_shift`)
      return row
    })
    if (exists.monthly && exists.recovery && !exists.assigns_shift) return
    const scripts: string[] = []
    if (!exists.monthly) {
      if (!exists.profiles) scripts.push('./schema.sql')
      else if (!exists.personal) scripts.push('./personal.sql')
      scripts.push('./teams.sql')
    }
    // Retain past assignments and attendance history, but stop assigning a default shift.
    const sql = scripts.map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n') + `
      ${exists.assigns_shift ? 'alter table pd.profiles alter column shift drop default;' : ''}
      create table if not exists pd.admin_recovery(
        owner int primary key references pd.profiles(id), digest text not null
      );
      revoke all on pd.admin_recovery from public, pd_member;
    `
    if (embedded) await embedded.exec('begin;' + sql + 'commit;')
    else await pool!.query('begin;' + sql + 'commit;')
  }
  if (embedded) await migrate()
  return {
    transaction,
    migrate,
    close: async () => {
      if (pool) await pool.end()
      else await embedded!.close()
    },
  }
}
export type DB = Awaited<ReturnType<typeof database>>
