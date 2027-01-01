import { z } from 'zod'
import {
  fields,
  kinds,
  contactFor,
  personalTrade,
  recordMessage,
  type Kind,
  type Profile,
  type Values,
  marks,
  local,
} from '../shared/model.ts'
import { check, phone, type Query } from './db.ts'

export const id = z.number().int().positive()
export const day = z.iso.date()
const time = z.iso.time({ precision: -1 })
export const shift = z
  .object({ name: z.string().trim().min(1).max(60), start: time, finish: time })
  .refine((s) => s.start < s.finish)
export async function event(
  q: Query,
  owner: number,
  message: string,
  target: string,
  recipient?: number,
) {
  await q('insert into audit_logs(owner,message,target) values($1,$2,$3)', [owner, message, target])
  await q(
    "insert into notifications(owner,message,target,recipient) select $1,$2,$3,id from profiles where (role='admin' or id=$4) and id<>$1 and state=1 and not deleted",
    [owner, message, target, recipient],
  )
}
export async function member(q: Query, uid: number) {
  await q("select set_config('pd.uid',$1,true)", [String(uid)])
  await q('set local role pd_member')
}
export const publicProfile = 'id,name,dept,role,state,deleted,username,phone,avatar,tech,forced,shift'
function photoPath(kind: Kind, ref: number, field: string) {
  return '/api/photo?kind=' + kind + '&ref=' + ref + '&field=' + field
}
export async function snapshot(q: Query, me: Profile) {
  if (me.forced) return { me }
  const admin = me.role === 'admin'
  const people = await q(
    'select ' +
      (admin ? publicProfile + ',created_at::date::text as joined' : 'id,name,dept,role,state,tech') +
      ' from profiles ' +
      (admin ? '' : 'where (id=actor() or ($1::boolean and id in (select owner from marketing_tasks where not deleted))) and not deleted ') +
      'order by name',
    admin ? [] : [me.dept === 'Marketing'],
  )
  const logs = await q(
    'select id,owner,message,target,created_at as at from audit_logs ' +
      (admin ? '' : 'where owner=actor()') +
      ' order by id desc limit 300',
  )
  const records = []
  for (const kind of kinds) {
    if (contactFor(me, kind)) continue
    const rows = await q(
      `select a.id,a.owner,a.confirmed,a.version,a.deleted,coalesce(p.data - array['photo','before','after'],'{}') || a.data as data,
 array(select k from jsonb_object_keys(p.data) k where k in ('photo','before','after')) as files from ${kind} a left join private_details p on p.ref=a.id and p.kind=$1
 where $2::boolean or (not a.deleted and ($3::boolean or a.owner=$4)) order by a.id desc`,
      [kind, admin, !personalTrade(kind), me.id],
    )
    for (const { files, ...record } of rows) {
      for (const field of files) record.data[field] = photoPath(kind, record.id, field)
      records.push({ ...record, kind })
    }
  }
  return {
    me,
    people,
    records,
    logs,
    attendance: await q(
      'select id,owner,day::text,start::text,finish::text,mark,note,shift,deleted from attendance order by day desc',
    ),
    shifts: await q('select id,name,start::text,finish::text from work_shifts order by id'),
    requests: await q('select id,owner,kind,target,data,state from requests order by id desc'),
    notifications: await q(
      `select n.id,n.owner,n.message,n.target,n.seen,n.created_at as at,p.name as author
       from notifications n left join profiles p on p.id=n.owner
       where n.recipient=actor() order by n.id desc`,
    ),
  }
}
function validateField(type: string | string[] | undefined, value: unknown) {
  if (Array.isArray(type)) return z.enum(type).parse(value)
  if (type === 'number' || type === 'money')
    return z.number().int().min(0).max(999999999999).parse(value)
  const v = z.string().trim().min(1).max(2000).parse(value)
  if (type === 'date') day.parse(v)
  if (type === 'datetime-local') z.iso.datetime({ local: true }).parse(v)
  if (type === 'tel') phone.parse(v)
  if (type === 'url') z.url({ protocol: /^https?$/ }).parse(v)
  return v
}
export async function saveRecord(q: Query, me: Profile, input: any) {
  const kind = z.enum(kinds).parse(input.kind)
  const admin = me.role === 'admin'
  const denied = contactFor(me, kind)
  if (denied) check(false, denied)
  const recordId = id.optional().parse(input.id)
  const [old] = recordId
    ? await q(`select * from ${kind} where id=$1 and not deleted for update`, [recordId])
    : []
  check(!recordId || (old && (admin || !personalTrade(kind) || old.owner === me.id)), 'Không tìm thấy bản ghi.')
  check(!old || old.version === input.version, 'Dữ liệu đã thay đổi. Vui lòng mở lại.')
  const owner = old?.owner ?? me.id
  if (!admin) check(!old?.confirmed, 'Dữ liệu đã được khóa.')
  const values = z.record(z.string(), z.union([z.string(), z.number()])).parse(input.data)
  const schema = fields[kind]
  for (const key of Object.keys(values)) check(Object.hasOwn(schema, key))
  const data: Values = kind === 'marketing_tasks'
    ? {}
    : { ...old?.data, at: old?.data.at || local().slice(0, 16) }
  // A legacy batch held a unit price. The simplified form submits its entire amount.
  if (old?.data.qty) delete data.qty
  const hidden: Values = {}
  for (const [key, f] of Object.entries(schema)) {
    const value = values[key]
    if (value === undefined || value === '') {
      check(!f.required && (!f.requiredOnCreate || old), 'Vui lòng nhập ' + f.label)
      if (key === 'payment' && value === '') delete data.payment
      continue
    }
    const target = f.private ? hidden : data
    target[key] = validateField(f.type, value)
  }
  if (kind === 'sales')
    check(
      !(
        await q(
          "select id from sales where owner=$3 and upper(trim(data->>'imei'))=upper($1) and not deleted and id<>$2 and left(data->>'at',7)=$4",
          [data.imei, recordId || 0, owner, String(data.at).slice(0, 7)],
        )
      ).length,
      'IMEI / Serial đã có trong danh sách bán hàng của bạn trong tháng này.',
    )
  if (!admin) await member(q, me.id)
  const [row] = old
    ? await q(`update ${kind} set data=$1,version=version+1 where id=$2 returning id`, [data, recordId])
    : await q(`insert into ${kind}(owner,data) values($1,$2) returning id`, [owner, data])
  await q('reset role')
  check(row)
  if (kind === 'marketing_tasks' || !old)
    await q(
      `insert into private_details(kind,ref,owner,data) values($1,$2,$3,$4)
       on conflict(kind,ref) do update set data=excluded.data || jsonb_strip_nulls(jsonb_build_object(
         'photo', private_details.data->'photo'
       ))`,
      [kind, row.id, owner, hidden],
    )
  await event(
    q,
    me.id,
    recordMessage(old ? 'Cập nhật' : 'Tạo', kind, row.id, data),
    kind + '/' + row.id,
    owner,
  )
  return row
}
export async function punch(q: Query, me: Profile) {
  const [row] = await q(
    `insert into attendance(owner,day,start,mark) values($1,current_date,localtime(0),$2)
     on conflict(owner,day) where not deleted do update
       set start=excluded.start,finish=null,mark=excluded.mark
       where attendance.start is null and attendance.mark=$3
     returning id`,
    [me.id, marks[0], marks[6]],
  )
  check(row, 'Hôm nay bạn đã chấm công hoặc đã được ghi nhận nghỉ.')
  await event(q, me.id, 'Chấm công vào làm', 'attendance/' + row.id)
}
export const correction = z
  .object({
    day,
    start: z.union([time, z.literal('')]).default(''),
    finish: z.union([time, z.literal('')]).default(''),
    mark: z.enum(marks),
    note: z.string().trim().min(1).max(500),
  })
  .refine((d) => !d.finish || (d.start && d.finish > d.start))
  .refine((d) =>
    d.mark === marks[0] || ((d.mark.startsWith('Nghỉ ') && d.mark !== marks[5]) || d.mark === marks[6] ? !d.start : !!d.start),
  )
export async function adjust(q: Query, uid: number, input: unknown) {
  const d = correction.parse(input)
  const [s] = await q(
    'select w.* from work_shifts w join profiles p on p.shift=w.id where p.id=$1 and not p.deleted',
    [uid],
  )
  check(s, 'Nhân viên không còn hoạt động.')
  const [a] = await q(
    `insert into attendance(owner,day,start,finish,mark,note,shift) values($1,$2,$3,$4,$5,$6,$7)
 on conflict(owner,day) where not deleted do update set start=excluded.start,finish=excluded.finish,mark=excluded.mark,note=excluded.note returning id`,
    [
      uid,
      d.day,
      d.start || null,
      d.finish || null,
      d.mark,
      d.note,
      s.name + ' · ' + s.start.slice(0, 5) + ' – ' + s.finish.slice(0, 5),
    ],
  )
  return 'attendance/' + a.id
}
