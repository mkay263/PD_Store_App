import { z } from 'zod'
import {
  fields,
  kinds,
  modules,
  code,
  type Kind,
  type Profile,
  type Values,
  marks,
  statuses,
} from '../shared/model.ts'
import { check, image, phone, type Query } from './db.ts'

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
      (admin ? publicProfile : 'id,name,dept,role,state,tech') +
      ' from profiles ' +
      (admin ? '' : 'where not deleted ') +
      'order by name',
  )
  const logs = await q(
    'select id,owner,message,target,created_at as at from audit_logs ' +
      (admin ? '' : 'where owner=actor()') +
      ' order by id desc limit 300',
  )
  const records = []
  for (const kind of kinds) {
    const rows = await q(
      `select a.id,a.owner,a.confirmed,a.version,a.deleted,a.data || coalesce(p.data - array['photo','before','after'],'{}') as data,
 array(select k from jsonb_object_keys(p.data) k where k in ('photo','before','after')) as files from ${kind} a left join private_details p on p.ref=a.id and p.kind=$1 order by a.id desc`,
      [kind],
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
      'select id,owner,message,target,seen,created_at as at from notifications where recipient=actor() order by id desc',
    ),
  }
}
function validateField(type: string | string[] | undefined, value: unknown) {
  if (type === 'tech') return id.parse(value)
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
  const recordId = id.optional().parse(input.id)
  const [old] = recordId
    ? await q(`select * from ${kind} where id=$1 and not deleted for update`, [recordId])
    : []
  check(!recordId || old, 'Không tìm thấy bản ghi.')
  check(!old || old.version === input.version, 'Dữ liệu đã thay đổi. Vui lòng mở lại.')
  const owner = old?.owner ?? (admin ? id.parse(input.owner) : me.id)
  if (!old && owner !== me.id)
    check(
      (await q('select id from profiles where id=$1 and state=1 and not deleted', [owner])).length,
      'Nhân viên không hoạt động.',
    )
  const progress = owner !== me.id && !admin
  if (!admin) {
    check(!old?.confirmed, 'Dữ liệu đã được khóa.')
    if (progress)
      check(kind === 'repair_orders' && me.tech && me.dept === 'Kỹ thuật' && old?.data.tech === me.id)
    if (kind === 'marketing_tasks') check(me.dept === 'Marketing')
  }
  const values = z.record(z.string(), z.union([z.string(), z.number()])).parse(input.data)
  const schema = fields[kind]
  for (const key of Object.keys(values))
    check(Object.hasOwn(schema, key) && (!progress || schema[key].progress))
  const data: Values = progress ? { ...old.data } : {}
  const hidden: Values = {}
  for (const [key, f] of Object.entries(schema)) {
    if (progress && !f.progress) continue
    const value = values[key]
    if (value === undefined || value === '') {
      check(!f.required, 'Vui lòng nhập ' + f.label)
      continue
    }
    if (f.type === 'file') {
      if (old && value === photoPath(kind, old.id, key)) {
        const [saved] = await q(
          'select data->>$1 as src from private_details where kind=$2 and ref=$3',
          [key, kind, old.id],
        )
        check(saved?.src && !progress)
        hidden[key] = saved.src
      } else {
        image(value)
        hidden[key] = value
      }
    } else (f.private ? hidden : data)[key] = validateField(f.type, value)
  }
  if (data.qty)
    check(
      Number(data.qty) <= 1000 && Number.isSafeInteger(Number(data.price) * Number(data.qty)),
      'Số lượng hoặc đơn giá quá lớn.',
    )
  if (schema.qty) check(data.qty, 'Số lượng phải lớn hơn 0.')
  if (data.tech !== old?.data.tech && data.tech)
    check(
      (
        await q(
          "select id from profiles where id=$1 and dept='Kỹ thuật' and tech and state=1 and not deleted",
          [id.parse(data.tech)],
        )
      ).length,
      'Kỹ thuật viên không hợp lệ.',
    )
  if (kind === 'repair_orders' && data.status === statuses[7])
    check(data.returned, 'Vui lòng nhập ngày trả máy.')
  if (kind === 'sales')
    check(
      !(
        await q(
          "select id from sales where upper(trim(data->>'imei'))=upper($1) and not deleted and id<>$2",
          [data.imei, recordId || 0],
        )
      ).length,
      'IMEI / Serial đã có trong giao dịch bán.',
    )
  if (!admin) await member(q, me.id)
  const [row] = old
    ? await q(`update ${kind} set data=$1,version=version+1 where id=$2 returning id`, [data, recordId])
    : await q(`insert into ${kind}(owner,data) values($1,$2) returning id`, [owner, data])
  await q('reset role')
  check(row)
  if (progress) {
    if (hidden.after)
      await q("update private_details set data=data||$1::jsonb where kind='repair_orders' and ref=$2", [
        hidden,
        row.id,
      ])
  } else
    await q(
      'insert into private_details(kind,ref,owner,data) values($1,$2,$3,$4) on conflict(kind,ref) do update set data=excluded.data',
      [kind, row.id, owner, hidden],
    )
  if (kind === 'repair_orders')
    await q('insert into repair_updates(owner,ref,status,detail) values($1,$2,$3,$4)', [
      me.id,
      row.id,
      data.status,
      data,
    ])
  await event(
    q,
    me.id,
    (old ? 'Cập nhật ' : 'Tạo ') +
      modules[kind] +
      ' · ' +
      code(kind, row.id) +
      ' · ' +
      data.name +
      (data.status ? ' · ' + data.status : ''),
    kind + '/' + row.id,
    progress ? owner : Number(data.tech) || owner,
  )
  return row
}
export async function punch(q: Query, me: Profile, finish: boolean) {
  const [s] = await q('select * from work_shifts where id=$1', [me.shift])
  const label = s.name + ' · ' + s.start.slice(0, 5) + ' – ' + s.finish.slice(0, 5)
  const [row] = finish
    ? await q(
        `update attendance set finish=localtime(0),mark=case when localtime(0)<$2::time and mark=$3 then $4 else mark end
 where owner=$1 and day=current_date and start is not null and finish is null and not deleted returning id`,
        [me.id, s.finish, marks[0], marks[2]],
      )
    : await q(
        `insert into attendance(owner,day,start,mark,shift) values($1,current_date,localtime(0),case when localtime(0)>$2::time then $3 else $4 end,$5)
 on conflict do nothing returning id`,
        [me.id, s.start, marks[1], marks[0], label],
      )
  check(row, 'Đã chấm công hoặc ca làm không hợp lệ.')
  await event(q, me.id, finish ? 'Chấm công tan làm' : 'Chấm công vào làm', 'attendance/' + row.id)
}
export const correction = z
  .object({
    day,
    start: z.union([time, z.literal('')]),
    finish: z.union([time, z.literal('')]),
    mark: z.enum(marks),
    note: z.string().trim().min(1).max(500),
  })
  .refine((d) => !d.finish || (d.start && d.finish > d.start))
  .refine((d) =>
    (d.mark.startsWith('Nghỉ ') && d.mark !== marks[5]) || d.mark === marks[6] ? !d.start : !!d.start,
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
