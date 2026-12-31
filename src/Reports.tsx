import { download } from './excel'
import React, { useState } from 'react'
import {
  Plus,
  FileDown,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Wrench,
  Store,
  Clock3,
  Megaphone,
  Users,
  CalendarCheck,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import {
  modules,
  kinds,
  local,
  dateVN,
  code,
  fields,
  marks,
  statuses,
  money,
  total,
  hours,
  days,
  departments,
  states,
  requestNames,
  type Snapshot,
  type Kind,
  type RecordData,
  type Attendance,
  type Values,
} from '../shared/model'
import { Activities, type Go, type Send } from './Workspace'
import { PhotoPicker } from './mobile'
import { Toast, upload, Table } from './ui'
type Props = { s: Snapshot; go: Go }
type Action = { send: Send; archive: (kind: string, id: number) => void }
type FormProps = Props & Action & { kind: Kind; current?: RecordData; edit: boolean }
const today = () => local().slice(0, 10)
const isAdmin = (s: Snapshot) => s.me.role === 'admin'
const staff = (s: Snapshot) =>
  s.people.filter((p) => !p.deleted && p.state === 1 && p.role === 'employee')
const name = (s: Snapshot, id: number) => s.people.find((p) => p.id === id)?.name || 'Đã xóa'
const count = (rows: RecordData[], key: string) => rows.reduce((n, r) => n + Number(r.data[key] || 0), 0)
const sum = (rows: RecordData[]) => rows.reduce((n, r) => n + total(r.data), 0)
function People({ s, value }: { s: Snapshot; value?: number }) {
  return (
    <select required name="owner" defaultValue={value || s.me.id}>
      {s.people
        .filter((p) => (p.state === 1 && !p.deleted) || p.id === value)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
    </select>
  )
}
export function WorkForm({ s, kind, current: r, send, archive, edit, go }: FormProps) {
  const admin = isAdmin(s)
  const owner = r?.owner || s.me.id
  const progress = !admin && owner !== s.me.id
  const canEdit =
    admin ||
    ((!progress || (kind === 'repair_orders' && s.me.tech && r?.data.tech === s.me.id)) &&
      !(kind === 'marketing_tasks' && s.me.dept !== 'Marketing'))
  const [version] = useState(r?.version)
  const [data, set] = useState<Values>(
    r?.data || {
      at: local().slice(0, kind === 'marketing_tasks' ? 10 : 16),
      ...(kind === 'sales' || kind === 'purchases' ? { qty: 1 } : {}),
      ...(kind === 'repair_orders' ? { status: statuses[0] } : {}),
    },
  )
  const [waiting, wait] = useState(false)
  const schema = fields[kind]
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    wait(true)
    try {
      const values: Values = {}
      for (const [key, f] of Object.entries(schema)) {
        if (progress && !f.progress) continue
        if (f.type === 'file') {
          const src =
            (await upload(
              (form.get('camera-' + key) as File)?.size ? form.get('camera-' + key) : form.get(key),
            )) || data[key]
          if (src) values[key] = src
        } else if (data[key] !== undefined && data[key] !== '') values[key] = data[key]
      }
      await send('record', {
        kind,
        id: r?.id,
        version,
        owner: Number(form.get('owner') || owner),
        data: values,
      })
    } catch (e: any) {
      Toast(e.message)
    } finally {
      wait(false)
    }
  }
  const entries = Object.entries(schema)
  const summary =
    kind === 'sales' || kind === 'purchases' ? (
      <strong>Tổng cộng · {money(total(data))}</strong>
    ) : kind === 'repair_orders' && data.price !== undefined ? (
      <strong>Còn lại · {money(Number(data.price) - Number(data.paid || 0))}</strong>
    ) : null
  if ((!edit || !canEdit || (r?.confirmed && !admin)) && r)
    return (
      <>
        <p>
          {name(s, owner)} · {r.confirmed ? 'Đã xác nhận' : 'Chưa xác nhận'}
        </p>
        <dl>
          {entries
            .filter(([k]) => data[k] !== undefined)
            .map(([k, f]) => (
              <div key={k}>
                <dt>{f.label}</dt>
                <dd>
                  {f.type === 'file' ? (
                    <img className="photo" src={String(data[k])} />
                  ) : f.type === 'url' ? (
                    <a href={String(data[k])} target="_blank" rel="noreferrer">
                      {data[k]}
                    </a>
                  ) : (
                    display(s, kind, k, data[k])
                  )}
                </dd>
              </div>
            ))}
        </dl>
        {summary}
        <div className="row wrap actions">
          {admin && (
            <>
              <button className="danger" onClick={() => archive(kind, r.id)}>
                Xóa
              </button>
              <button onClick={() => send('confirm', { kind, id: r.id, value: !r.confirmed })}>
                {r.confirmed ? 'Mở khóa' : 'Xác nhận'}
              </button>
            </>
          )}
          {canEdit &&
            (r.confirmed && !admin ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void send(
                    'request',
                    { kind, id: r.id, data: Object.fromEntries(new FormData(e.currentTarget)) },
                    'Đã gửi yêu cầu',
                  )
                }}
              >
                <label>
                  Lý do cần chỉnh sửa
                  <input required name="note" />
                </label>
                <button>Gửi yêu cầu chỉnh sửa</button>
              </form>
            ) : (
              <button className="primary" onClick={() => go(kind + '/' + r.id + '/edit')}>
                {progress ? 'Cập nhật tiến độ' : 'Chỉnh sửa'}
              </button>
            ))}
        </div>
      </>
    )
  return (
    <form onSubmit={save}>
      {admin && !r ? (
        <label>
          Nhân viên
          <People s={s} />
        </label>
      ) : (
        <p>
          {name(s, owner)} · {modules[kind]}
        </p>
      )}
      <div className="grid2">
        {entries.map(([key, f]) => {
          if (progress && !f.progress) return null
          const props = {
            required: f.required,
            name: key,
            'aria-label': f.label,
            value: data[key] ?? '',
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
              set({
                ...data,
                [key]:
                  e.target.value !== '' && ['money', 'number', 'tech'].includes(String(f.type))
                    ? Number(e.target.value)
                    : e.target.value,
              }),
          }
          const numeric = f.type === 'money' || f.type === 'number'
          return (
            <div key={key} className="field">
              {f.label}
              {f.required ? ' *' : ''}
              {f.type === 'money' ? ' (₫)' : ''}
              {f.type === 'file' ? (
                <>
                  {data[key] && (
                    <>
                      <img className="photo" src={String(data[key])} />
                      <button type="button" onClick={() => set({ ...data, [key]: '' })}>
                        Bỏ ảnh
                      </button>
                    </>
                  )}
                  <PhotoPicker name={key} />
                </>
              ) : Array.isArray(f.type) ? (
                <select {...props}>
                  <option value="">Chọn…</option>
                  {f.type.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : f.type === 'tech' ? (
                <select {...props}>
                  <option value="">Chưa phân công</option>
                  {s.people
                    .filter((p) => p.dept === 'Kỹ thuật' && p.state === 1 && p.tech && !p.deleted)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  {...props}
                  min={numeric ? (key === 'qty' ? 1 : 0) : undefined}
                  type={numeric ? 'number' : f.type || 'text'}
                />
              )}
            </div>
          )
        })}
      </div>
      {summary}
      <button className="primary" disabled={waiting}>
        Lưu dữ liệu
      </button>
    </form>
  )
}
function display(s: Snapshot, kind: Kind, k: string, v: string | number) {
  if (v === undefined) return '—'
  const f = fields[kind][k]
  if (f.type === 'url') return String(v)
  if (f.type === 'tech') return name(s, Number(v))
  if (f.type === 'money') return money(Number(v))
  if (f.type === 'date' || f.type === 'datetime-local')
    return dateVN(String(v)) + ' ' + String(v).slice(11, 16)
  return v
}
function useFilter(s: Snapshot, initial: string) {
  const [start, from] = useState(initial),
    [end, to] = useState(initial ? today() : ''),
    [who, user] = useState(''),
    [dept, department] = useState(''),
    [query, search] = useState(''),
    [status, filter] = useState('')
  function match(day: string, id: number) {
    return (
      (!start || day >= start) &&
      (!end || day <= end) &&
      (!who || id === Number(who)) &&
      (!dept || s.people.some((p) => p.id === id && p.dept === dept))
    )
  }
  const filters = (
    <>
      <label>
        Từ ngày
        <input type="date" value={start} onChange={(e) => from(e.target.value)} />
      </label>
      <label>
        Đến ngày
        <input type="date" value={end} onChange={(e) => to(e.target.value)} />
      </label>
      {isAdmin(s) && (
        <>
          <select
            aria-label="Bộ phận"
            value={dept}
            onChange={(e) => {
              department(e.target.value)
              user('')
            }}
          >
            <option value="">Tất cả bộ phận</option>
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select aria-label="Nhân viên" value={who} onChange={(e) => user(e.target.value)}>
            <option value="">Tất cả nhân viên</option>
            {s.people
              .filter((p) => !p.deleted && (!dept || p.dept === dept))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </>
      )}
    </>
  )
  function options(values: string[]) {
    return (
      <select aria-label="Trạng thái" value={status} onChange={(e) => filter(e.target.value)}>
        <option value="">Mọi trạng thái</option>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    )
  }
  const records = s.records
    .filter(
      (r) =>
        !r.deleted &&
        match(String(r.data.at).slice(0, 10), r.owner) &&
        (!status ||
          r.data.status === status ||
          (r.confirmed ? 'Đã xác nhận' : 'Chưa xác nhận') === status) &&
        [r.data.name, r.data.imei, code(r.kind, r.id), name(s, r.owner), r.data.customer]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => String(b.data.at).localeCompare(String(a.data.at)))
  return {
    start,
    end,
    from,
    to,
    who,
    user,
    dept,
    department,
    query,
    search,
    status,
    filter,
    filters,
    options,
    records,
    match,
  }
}
function range(f: ReturnType<typeof useFilter>) {
  return (
    <select
      aria-label="Khoảng thời gian"
      value=""
      onChange={(e) => {
        const d = today()
        const v = e.target.value
        f.from(
          v === 'month'
            ? d.slice(0, 7) + '-01'
            : v === 'year'
              ? d.slice(0, 4) + '-01-01'
              : v === 'today'
                ? d
                : '',
        )
        f.to(v === 'all' ? '' : d)
      }}
    >
      <option disabled value="">
        Khoảng thời gian
      </option>
      <option value="today">Hôm nay</option>
      <option value="month">Tháng này</option>
      <option value="year">Năm nay</option>
      <option value="all">Tất cả</option>
    </select>
  )
}
type Row = (string | number)[]
function exportButton(label: string, head: string[], rows: Row[]) {
  return (
    <button disabled={!rows.length} onClick={() => download(label, head, rows)}>
      <FileDown />
      Xuất Excel
    </button>
  )
}
export function Report({
  s,
  go,
  page,
  addButton,
}: Props & { page: string; addButton: React.ReactNode }) {
  const reports = {
    ...modules,
    attendance: 'Chấm công',
    staff: 'Nhân viên',
    performance: 'Hiệu suất nhân viên',
  }
  const [key, set] = useState(page === 'reports' ? 'sales' : page)
  const f = useFilter(s, page === 'reports' ? today().slice(0, 7) + '-01' : '')
  const k = key as Kind
  const list = f.records.filter((r) => r.kind === k)
  const cols = Object.keys(fields[k] || {}).filter((c) => fields[k][c].type !== 'file')
  const employees = s.people.filter(
    (p) =>
      !p.deleted &&
      f.match(f.start || f.end, p.id) &&
      p.name.toLowerCase().includes(f.query.toLowerCase()),
  )
  const attendance = s.attendance.filter(
    (a) => !a.deleted && f.match(a.day, a.owner) && (!f.status || f.status === a.mark),
  )
  let head: string[], rows: Row[], exportRows: Row[], exportHead: string[]
  let open: ((i: number) => void) | undefined
  if (key === 'performance') {
    head = [
      'Nhân viên',
      'Ngày công',
      'Giờ làm',
      'Máy bán',
      'Doanh số',
      'Máy thu',
      'Tiền thu',
      'Sửa chữa',
      'Marketing',
      'Lượt xem',
      'Tương tác',
      'Khách tiềm năng',
      'Chi phí QC',
    ]
    rows = employees.map((p) => {
      const work = f.records.filter((r) => r.owner === p.id)
      const sales = work.filter((r) => r.kind === 'sales'),
        purchases = work.filter((r) => r.kind === 'purchases'),
        marketing = work.filter((r) => r.kind === 'marketing_tasks')
      const att = attendance.filter((a) => a.owner === p.id)
      return [
        p.name,
        att.reduce((n, a) => n + days(a), 0),
        Number(att.reduce((n, a) => n + hours(a), 0).toFixed(2)),
        count(sales, 'qty'),
        sum(sales),
        count(purchases, 'qty'),
        sum(purchases),
        work.filter((r) => r.kind === 'repair_orders').length,
        marketing.length,
        ...['views', 'interactions', 'leads', 'cost'].map((c) => count(marketing, c)),
      ]
    })
  } else if (key === 'staff') {
    head = ['Nhân viên', 'Tên đăng nhập', 'Điện thoại', 'Bộ phận', 'Trạng thái']
    rows = employees
      .filter((p) => !f.status || states[p.state] === f.status)
      .map((p) => [p.name, p.username!, p.phone!, p.dept, states[p.state]])
  } else if (key === 'attendance') {
    head = attendanceHead
    rows = attendance.map((a) => attendanceRow(a, s))
    open = (i) => go('attendance/' + attendance[i].id)
  } else {
    head = [
      'Mã',
      'Thời gian',
      k === 'marketing_tasks' ? 'Công việc' : 'Tên máy',
      'Nhân viên',
      ...(k === 'marketing_tasks'
        ? ['Nền tảng', 'Lượt xem']
        : k === 'repair_orders'
          ? ['IMEI / Serial', 'Kỹ thuật viên']
          : ['IMEI / Serial', 'Số lượng', 'Thành tiền']),
      'Trạng thái',
      'Duyệt',
    ]
    rows = list.map((r) => {
      const d = r.data
      return [
        code(k, r.id),
        display(s, k, 'at', d.at),
        d.name,
        name(s, r.owner),
        ...(k === 'marketing_tasks'
          ? [d.platform, d.views || 0]
          : k === 'repair_orders'
            ? [d.imei, d.tech ? name(s, Number(d.tech)) : '—']
            : [d.imei, d.qty, money(total(d))]),
        String(d.status || d.payment || d.condition),
        r.confirmed ? 'Đã xác nhận' : 'Chờ duyệt',
      ]
    })
    open = (i) => go(k + '/' + list[i].id)
  }
  exportHead = head
  exportRows = rows
  if (fields[k]) {
    exportHead = [
      'Mã',
      'Nhân viên',
      ...cols.map((c) => fields[k][c].label),
      'Tổng tiền',
      'Còn lại',
      'Đã xác nhận',
    ]
    exportRows = list.map((r) => [
      code(k, r.id),
      name(s, r.owner),
      ...cols.map((c) =>
        fields[k][c].type === 'money' ? (r.data[c] ?? '') : display(s, k, c, r.data[c]),
      ),
      total(r.data),
      k === 'repair_orders' ? total(r.data) - Number(r.data.paid || 0) : '',
      r.confirmed ? 'Có' : 'Không',
    ])
  }
  return (
    <div className="panel">
      <div className="filters">
        {page === 'reports' && (
          <select
            className="prominent"
            value={key}
            onChange={(e) => {
              set(e.target.value)
              f.filter('')
              f.search('')
            }}
          >
            {Object.entries(reports).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        )}
        {fields[k] && (
          <input
            placeholder="Tìm máy, IMEI, công việc, nhân viên…"
            type="search"
            value={f.query}
            onChange={(e) => f.search(e.target.value)}
          />
        )}
        {key !== 'staff' && range(f)}
        {f.filters}
        {key !== 'performance' &&
          f.options(
            key === 'staff'
              ? states
              : key === 'attendance'
                ? marks
                : [
                    'Đã xác nhận',
                    'Chưa xác nhận',
                    ...(k === 'repair_orders'
                      ? statuses
                      : k === 'marketing_tasks'
                        ? (fields[k].status.type as string[])
                        : []),
                  ],
          )}
        {addButton}
        {isAdmin(s) && exportButton(reports[key as keyof typeof reports], exportHead, exportRows)}
      </div>
      {fields[k] && (
        <div className="row wrap totals">
          {k === 'marketing_tasks' ? (
            <>
              {count(list, 'views')} lượt xem · {count(list, 'interactions')} tương tác ·{' '}
              {count(list, 'leads')} khách tiềm năng · {money(count(list, 'cost'))}
            </>
          ) : k === 'repair_orders' ? (
            <>
              {list.length} phiếu · Đã thu {money(count(list, 'paid'))} · Còn lại{' '}
              {money(sum(list) - count(list, 'paid'))}
            </>
          ) : (
            <>
              {count(list, 'qty')} máy · {money(sum(list))}
            </>
          )}
        </div>
      )}
      <Table
        key={key + f.query + f.start + f.end + f.status + f.who + f.dept}
        {...{ head, rows, open }}
      />
    </div>
  )
}
const attendanceHead = [
  'Ngày',
  'Nhân viên',
  'Bộ phận',
  'Ca',
  'Vào',
  'Ra',
  'Giờ làm',
  'Trạng thái',
  'Ghi chú',
]
function attendanceRow(a: Attendance, s: Snapshot) {
  return [
    dateVN(a.day),
    name(s, a.owner),
    s.people.find((p) => p.id === a.owner)?.dept || '—',
    a.shift || '—',
    a.start || '—',
    a.finish || '—',
    Number(hours(a).toFixed(2)),
    a.mark,
    a.note,
  ]
}
function Punch({ s, send, today }: { s: Snapshot; send: Send; today: string }) {
  const a = s.attendance.find((a) => !a.deleted && a.owner === s.me.id && a.day === today.slice(0, 10))
  return (
    <div className="row wrap">
      {a && (
        <span>
          {a.start || a.mark} {a.finish && ' – ' + a.finish}
        </span>
      )}
      <button
        className="primary"
        disabled={!!a && (!a.start || !!a.finish)}
        onClick={() =>
          send('punch', { finish: !!a }, a ? 'Đã chấm công tan làm' : 'Đã chấm công vào làm')
        }
      >
        <Clock3 />
        {a ? (a.finish ? 'Đã tan làm' : a.start ? 'Tan làm' : a.mark) : 'Vào làm'}
      </button>
    </div>
  )
}
type Timed = Props & { send: Send; today: string }
export function Calendar({ s, go, today, send, addButton }: Timed & { addButton: React.ReactNode }) {
  const admin = isAdmin(s)
  const [selected, byDay] = useState('')
  const [month, set] = useState(today.slice(0, 7))
  const [filter, by] = useState(''),
    [dept, setDept] = useState('')
  const [status, mark] = useState('')
  const list = s.attendance.filter(
    (a) =>
      !a.deleted &&
      a.day.startsWith(month) &&
      (!filter || a.owner === Number(filter)) &&
      (!dept || s.people.find((p) => p.id === a.owner)?.dept === dept) &&
      (!status || a.mark === status),
  )
  const [y, m] = month.split('-').map(Number)
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const length = new Date(y, m, 0).getDate()
  const rows = list.map((a) => attendanceRow(a, s))
  return (
    <>
      <div className="panel">
        <div className="row between wrap">
          <h2>
            {dateVN(today)} · {today.slice(11)}
          </h2>
          <Punch {...{ s, send, today }} />
        </div>
        <div className="filters">
          <select
            aria-label="Tháng"
            value={m}
            onChange={(e) => {
              set(y + '-' + e.target.value.padStart(2, '0'))
              byDay('')
            }}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                Tháng {i + 1}
              </option>
            ))}
          </select>
          <input
            aria-label="Năm"
            required
            type="number"
            min={2000}
            max={9999}
            defaultValue={y}
            onChange={(e) => {
              if (e.currentTarget.value.length === 4 && e.currentTarget.validity.valid) {
                set(e.target.value + month.slice(4))
                byDay('')
              }
            }}
          />
          {admin && (
            <>
              <select
                onChange={(e) => {
                  setDept(e.target.value)
                  by('')
                }}
              >
                <option value="">Mọi bộ phận</option>
                {departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <select value={filter} onChange={(e) => by(e.target.value)}>
                <option value="">Mọi nhân viên</option>
                {s.people
                  .filter((p) => !p.deleted && (!dept || p.dept === dept))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </>
          )}
          <select onChange={(e) => mark(e.target.value)}>
            <option value="">Mọi trạng thái</option>
            {marks.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          {admin ? (
            <>
              {addButton}
              {exportButton('Chấm công', attendanceHead, rows)}
            </>
          ) : (
            <button onClick={() => go('attendance/new')}>Yêu cầu điều chỉnh</button>
          )}
        </div>
        <Stats
          items={[
            ['Ngày công', list.reduce((n, a) => n + days(a), 0)],
            [
              'Ngày nghỉ',
              list.reduce(
                (n, a) => n + (a.mark.startsWith('Nghỉ') ? (a.mark === marks[5] ? 0.5 : 1) : 0),
                0,
              ),
            ],
            ['Đi muộn', list.filter((a) => a.mark === marks[1]).length],
            ['Giờ làm', list.reduce((n, a) => n + hours(a), 0).toFixed(2)],
          ]}
        />
        <div className="calendar">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
            <b key={d}>{d}</b>
          ))}
          {Array.from({ length }, (_, i) => {
            const day = month + '-' + String(i + 1).padStart(2, '0')
            const records = list.filter((a) => a.day === day)
            return (
              <button
                key={i}
                className={day === today.slice(0, 10) ? 'selected' : ''}
                style={!i ? { gridColumnStart: offset + 1 } : {}}
                onClick={() => {
                  if (records.length === 1) go('attendance/' + records[0].id)
                  else if (records.length) byDay(day)
                  else go('attendance/new/' + day)
                }}
              >
                {i + 1}
                <small>{records.length > 1 ? records.length + ' lượt' : records[0]?.mark || '—'}</small>
              </button>
            )
          })}
        </div>
      </div>
      <div className="panel">
        <h2>Lịch sử chấm công</h2>
        {selected && <button onClick={() => byDay('')}>{dateVN(selected)} ×</button>}
        <Table
          head={attendanceHead}
          rows={list.filter((a) => !selected || a.day === selected).map((a) => attendanceRow(a, s))}
          open={(i) => go('attendance/' + list.filter((a) => !selected || a.day === selected)[i].id)}
        />
      </div>
      {!admin && (
        <div className="panel">
          <h2>Yêu cầu của tôi</h2>
          {s.requests.map((r) => (
            <p key={r.id}>
              {r.data.day || r.target} · {r.data.note} · {r.state}
            </p>
          ))}
        </div>
      )}
    </>
  )
}
export function Correction({
  s,
  a,
  send,
  archive,
  day,
}: Action & { s: Snapshot; a?: Attendance; day?: string }) {
  const admin = isAdmin(s)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget))
        const owner = Number(f.owner)
        delete f.owner
        void send(admin ? 'adjust' : 'request', { kind: 'attendance', owner, data: f })
      }}
    >
      {admin && (
        <label>
          Nhân viên
          <People s={s} value={a?.owner} />
        </label>
      )}
      <label>
        Ngày
        <input type="date" name="day" defaultValue={a?.day || day || today()} required readOnly={!!a} />
      </label>
      <div className="grid2">
        <label>
          Giờ vào
          <input name="start" type="time" defaultValue={a?.start?.slice(0, 5)} />
        </label>
        <label>
          Giờ ra
          <input name="finish" type="time" defaultValue={a?.finish?.slice(0, 5)} />
        </label>
      </div>
      <label>
        Trạng thái
        <select name="mark" defaultValue={a?.mark}>
          {marks.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Lý do điều chỉnh
        <input required name="note" defaultValue={a?.note} />
      </label>
      <div className="row between">
        {a && admin && (
          <button className="danger" type="button" onClick={() => archive('attendance', a.id)}>
            Xóa
          </button>
        )}
        <button className="primary">{admin ? 'Lưu chấm công' : 'Gửi yêu cầu'}</button>
      </div>
    </form>
  )
}
function Stats({ items }: { items: (string | number)[][] }) {
  const attendance = items[0]?.[0] === 'Ngày công' || items[0]?.[0] === 'Nhân viên'
  const icons = attendance
    ? [Users, CalendarCheck, Clock3, CheckCircle2]
    : [ShoppingBag, Store, Wrench, Megaphone, ShoppingBag, Store, Clock3, CheckCircle2]
  return (
    <div className="stats">
      {items.map(([label, value], i) => {
        const Icon = icons[i]
        return (
          <div key={label}>
            <i>
              <Icon />
            </i>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        )
      })}
    </div>
  )
}
function Bars({ title, values }: { title: string; values: [string, number][] }) {
  const max = Math.max(1, ...values.map((v) => v[1]))
  return (
    <div className="panel">
      <h3>{title}</h3>
      {!values.length && <p className="empty">Chưa có dữ liệu</p>}
      {values.map(([key, n]) => (
        <div className="bar" key={key}>
          <span>{key}</span>
          <div>
            <div style={{ width: (n / max) * 100 + '%' }} />
          </div>
          {n.toLocaleString('vi-VN')}
        </div>
      ))}
    </div>
  )
}
export function Dashboard({ s, go, today, send }: Timed) {
  const admin = isAdmin(s)
  const f = useFilter(s, today.slice(0, 10))
  const [group, groupBy] = useState(10)
  const att = s.attendance.filter(
    (a) => !a.deleted && a.day === today.slice(0, 10) && staff(s).some((p) => p.id === a.owner),
  )
  const own = s.attendance.filter(
    (a) => !a.deleted && a.owner === s.me.id && a.day.startsWith(today.slice(0, 7)),
  )
  const work = f.records.filter(
    (r) => admin || r.owner === s.me.id || (r.kind === 'repair_orders' && r.data.tech === s.me.id),
  )
  const sale = work.filter((r) => r.kind === 'sales'),
    buy = work.filter((r) => r.kind === 'purchases'),
    repair = work.filter((r) => r.kind === 'repair_orders'),
    marketing = work.filter((r) => r.kind === 'marketing_tasks')
  const dates = Array.from(new Set(sale.map((r) => String(r.data.at).slice(0, group)))).sort()
  const quick: Kind[] =
    s.me.dept === 'Marketing'
      ? ['marketing_tasks', 'sales', 'purchases', 'repair_orders']
      : s.me.dept === 'Kỹ thuật'
        ? ['repair_orders', 'sales', 'purchases']
        : admin
          ? kinds
          : ['sales', 'purchases', 'repair_orders']
  return (
    <>
      <div className="welcome">
        <div>
          <h1>Xin chào, {s.me.name}!</h1>
          <p>
            {admin ? 'Quản trị viên' : s.me.dept} · {dateVN(today)} · {today.slice(11)}
          </p>
        </div>
        <Punch {...{ s, send, today }} />
      </div>
      <div className="row wrap quick">
        {quick.map((k) => (
          <button key={k} onClick={() => go(k + '/new')}>
            <Plus />
            {modules[k]}
          </button>
        ))}
      </div>
      {admin ? (
        <Stats
          items={[
            ['Nhân viên', staff(s).length],
            ['Đang làm việc', att.filter((a) => a.start && !a.finish).length],
            ['Nghỉ hôm nay', att.filter((a) => a.mark.startsWith('Nghỉ')).length],
            ['Chưa chấm công', staff(s).length - att.filter((a) => a.mark !== marks[6]).length],
          ]}
        />
      ) : (
        <div className="panel">
          Tháng {today.slice(5, 7)} · <b>{own.reduce((n, a) => n + days(a), 0)} ngày công</b>
        </div>
      )}
      <div className="filters">
        {range(f)}
        {f.filters}
      </div>
      <Stats
        items={[
          ['Máy bán', count(sale, 'qty')],
          ['Máy thu mua', count(buy, 'qty')],
          ['Phiếu sửa chữa', repair.length],
          ['Marketing hoàn thành', marketing.filter((r) => r.data.status === 'Hoàn thành').length],
          ['Doanh số bán', money(sum(sale))],
          ['Tiền thu mua', money(sum(buy))],
          ['Đang sửa', repair.filter((r) => r.data.status === statuses[5]).length],
          [
            'Đã sửa xong',
            repair.filter((r) => statuses.slice(6, 8).includes(String(r.data.status))).length,
          ],
        ]}
      />
      {admin && (
        <div className="grid2">
          <div className="chart">
            <select
              aria-label="Nhóm doanh số"
              onChange={(e) => {
                groupBy(Number(e.target.value))
                if (e.target.value === '7' && f.start === f.end) f.from(today.slice(0, 4) + '-01-01')
              }}
            >
              <option value="10">Theo ngày</option>
              <option value="7">Theo tháng</option>
            </select>
            <Bars
              title="Doanh số (₫)"
              values={dates.map((d) => [
                d.split('-').reverse().join('/'),
                sum(sale.filter((r) => String(r.data.at).startsWith(d))),
              ])}
            />
          </div>
          <Bars
            title="Kết quả theo nhân viên · số máy bán"
            values={staff(s).map((p) => [
              p.name,
              count(
                sale.filter((r) => r.owner === p.id),
                'qty',
              ),
            ])}
          />
          <Bars
            title="Tiến độ sửa chữa"
            values={statuses
              .map((st): [string, number] => [st, repair.filter((r) => r.data.status === st).length])
              .filter((v) => v[1])}
          />
          <Bars
            title="Chấm công hôm nay"
            values={marks.map((m) => [
              m,
              m === marks[6]
                ? staff(s).length - att.filter((a) => a.mark !== marks[6]).length
                : att.filter((a) => a.mark === m).length,
            ])}
          />
          <Bars
            title="Số lượng máy"
            values={[
              [modules.sales, count(sale, 'qty')],
              [modules.purchases, count(buy, 'qty')],
            ]}
          />
          <div className="panel">
            <h3>Chờ phê duyệt</h3>
            {s.people
              .filter((p) => !p.deleted && !p.state)
              .map((p) => (
                <button key={p.id} className="activity" onClick={() => go('staff/' + p.id)}>
                  {p.name} · Đăng ký
                  <ArrowRight />
                </button>
              ))}
            {s.requests
              .filter((r) => r.state === 'Chờ duyệt')
              .map((r) => (
                <button className="activity" key={r.id} onClick={() => go('requests')}>
                  {name(s, r.owner)} · {requestNames[r.kind]}
                  <ArrowRight />
                </button>
              ))}
            {!s.people.some((p) => !p.deleted && !p.state) &&
              !s.requests.some((r) => r.state === 'Chờ duyệt') && <p>Đã xử lý tất cả yêu cầu</p>}
          </div>
        </div>
      )}
      <div className="grid2">
        <div className="panel">
          <h3>Hoạt động gần đây</h3>
          <Activities items={s.logs.slice(0, 6)} people={s.people} go={go} />
        </div>
        <div className="panel">
          <h3>Thông báo</h3>
          <Activities items={s.notifications.slice(0, 6)} people={s.people} go={go} read={send} />
        </div>
      </div>
    </>
  )
}
