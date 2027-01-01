import { download } from './excel'
import React, { useState } from 'react'
import {
  LockKeyhole,
  Plus,
  FileDown,
  Search,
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
  shortName,
  local,
  dateVN,
  code,
  fields,
  contactFor,
  personalTrade,
  paymentMethods,
  isDeviceComplete,
  marks,
  money,
  total,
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
import { Toast, Table } from './ui'
type Props = { s: Snapshot; go: Go }
type Action = { send: Send; archive: (kind: string, id: number) => void }
type FormProps = Props & Action & { kind: Kind; current?: RecordData; edit: boolean }
const today = () => local().slice(0, 10)
const isAdmin = (s: Snapshot) => s.me.role === 'admin'
const staff = (s: Snapshot) =>
  s.people.filter((p) => !p.deleted && p.state === 1 && p.role === 'employee')
const name = (s: Snapshot, id: number) => shortName(s.people.find((p) => p.id === id)?.name || 'Đã xóa')
const count = (rows: RecordData[], key: string) =>
  rows.reduce((n, r) => n + Number(r.data[key] ?? (key === 'qty' ? 1 : 0)), 0)
const sum = (rows: RecordData[]) => rows.reduce((n, r) => n + total(r.data), 0)
function People({ s, value }: { s: Snapshot; value?: number }) {
  return (
    <select required name="owner" defaultValue={value || s.me.id}>
      {s.people
        .filter((p) => (p.state === 1 && !p.deleted) || p.id === value)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {shortName(p.name)}
          </option>
        ))}
    </select>
  )
}
export function WorkForm({ s, kind, current: r, send, archive, edit, go }: FormProps) {
  const admin = isAdmin(s)
  const owner = r?.owner || s.me.id
  const marketing = kind === 'marketing_tasks'
  const canEdit = admin || !personalTrade(kind) || owner === s.me.id
  const [version] = useState(r?.version)
  const [data, set] = useState<Values>(() => {
    if (!r) return marketing ? { at: today() } : {}
    if (marketing) return r.data
    const values: Values = { ...r.data, price: r.data.price === undefined ? '' : total(r.data) }
    if (edit && !paymentMethods.includes(String(values.payment))) delete values.payment
    return values
  })
  const [waiting, wait] = useState(false)
  const schema = fields[kind]
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    try {
      const values: Values = {}
      for (const key of Object.keys(schema)) {
        if (data[key] !== undefined && (data[key] !== '' || key === 'payment')) values[key] = data[key]
      }
      await send('record', {
        kind,
        id: r?.id,
        version,
        data: values,
      })
    } catch (e: any) {
      Toast(e.message)
    } finally {
      wait(false)
    }
  }
  const entries = Object.entries(schema)
  if ((!edit || !canEdit || (r?.confirmed && !admin)) && r)
    return (
      <>
        {marketing && <p>{name(s, owner)} · {r.confirmed ? 'Đã xác nhận' : 'Chưa xác nhận'}</p>}
        <dl>
          {!marketing && <div><dt>Ngày tạo</dt><dd>{dateVN(String(data.at))}</dd></div>}
          {entries
            .filter(([k]) => !marketing || data[k] !== undefined)
            .map(([k, f]) => (
              <div key={k}>
                <dt>{f.label}</dt>
                <dd>
                  {f.type === 'url' ? (
                    <a href={String(data[k])} target="_blank" rel="noreferrer">
                      {data[k]}
                    </a>
                  ) : (
                    display(s, kind, k, data[k])
                  )}
                </dd>
              </div>
            ))}
          {marketing && data.photo && (
            <div>
              <dt>Ảnh minh chứng</dt>
              <dd><img className="photo" src={String(data.photo)} alt="Ảnh minh chứng" /></dd>
            </div>
          )}
        </dl>
        <div className="row wrap actions">
          {(admin || (!marketing && owner === s.me.id)) && (
            <button className="danger" onClick={() => archive(kind, r.id)}>
              Xóa
            </button>
          )}
          {admin && (
            <button onClick={() => send('confirm', { kind, id: r.id, value: !r.confirmed })}>
              {r.confirmed ? 'Mở khóa' : 'Xác nhận'}
            </button>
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
                Chỉnh sửa
              </button>
            ))}
        </div>
      </>
    )
  return (
    <form onSubmit={save}>
      {!marketing && <p>Ngày tạo · {dateVN(String(r?.data.at || today()))}</p>}
      <div className="grid2">
        {entries.map(([key, f]) => {
          const props = {
            required: f.required || (f.requiredOnCreate && !r),
            name: key,
            'aria-label': f.label,
            value: data[key] ?? '',
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
              set({
                ...data,
                [key]:
                  e.target.value !== '' && ['money', 'number'].includes(String(f.type))
                    ? Number(e.target.value)
                    : e.target.value,
              }),
          }
          const numeric = f.type === 'money' || f.type === 'number'
          return (
            <div key={key} className="field">
              {f.label}
              {props.required ? ' *' : ''}
              {f.type === 'money' ? ' (₫)' : ''}
              {Array.isArray(f.type) ? (
                <select {...props}>
                  <option value="">{key === 'payment' ? 'Chưa chọn' : 'Chọn…'}</option>
                  {(key !== 'payment' && data[key] && !f.type.includes(String(data[key]))) ? (
                    <option value={String(data[key])}>{data[key]}</option>
                  ) : null}
                  {f.type.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : (
                <input
                  {...props}
                  min={numeric ? 0 : undefined}
                  type={numeric ? 'number' : f.type || 'text'}
                />
              )}
            </div>
          )
        })}
      </div>
      <button className="primary" disabled={waiting}>
        Lưu dữ liệu
      </button>
    </form>
  )
}
function display(s: Snapshot, kind: Kind, k: string, v: string | number) {
  if (v === undefined || v === '') return k === 'payment' ? 'Chưa chọn' : '—'
  const f = fields[kind][k]
  if (f.type === 'url') return String(v)
  if (f.type === 'money') return money(Number(v))
  if (f.type === 'date' || f.type === 'datetime-local')
    return dateVN(String(v)) + ' ' + String(v).slice(11, 16)
  return v
}
function TradeMonth({ s, month, currentMonth, setMonth }: {
  s: Snapshot
  month: string
  currentMonth: string
  setMonth: (month: string) => void
}) {
  const [year, number] = month.split('-')
  const currentYear = Number(currentMonth.slice(0, 4))
  const firstYear = s.records.reduce((first, r) => {
    if (!personalTrade(r.kind) || r.deleted) return first
    const created = Number(String(r.data.at).slice(0, 4))
    return created > 0 && created < first ? created : first
  }, currentYear - 9)
  function change(value: string) {
    setMonth(value >= currentMonth ? '' : value)
  }
  return (
    <>
      <label>
        Tháng giao dịch
        <select value={number} onChange={(e) => change(year + '-' + e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => {
            const value = String(i + 1).padStart(2, '0')
            return (
              <option key={value} value={value} disabled={year + '-' + value > currentMonth}>
                Tháng {i + 1}
              </option>
            )
          })}
        </select>
      </label>
      <label>
        Năm giao dịch
        <select value={year} onChange={(e) => change(e.target.value + '-' + number)}>
          {Array.from({ length: currentYear - firstYear + 1 }, (_, i) => (
            <option key={i} value={currentYear - i}>Năm {currentYear - i}</option>
          ))}
        </select>
      </label>
    </>
  )
}

function useFilter(s: Snapshot, initial: string, personal = false) {
  const [start, from] = useState(initial),
    [end, to] = useState(initial ? today() : ''),
    [who, user] = useState(''),
    [dept, department] = useState(''),
    [query, search] = useState(''),
    [status, filter] = useState('')
  const currentMonth = today().slice(0, 7)
  const [period, setMonth] = useState('')
  const month = period || currentMonth
  function match(day: string, id: number) {
    if (personal) return (isAdmin(s) || id === s.me.id) && day.slice(0, 7) === month
    return (
      (!start || day >= start) &&
      (!end || day <= end) &&
      (!who || id === Number(who)) &&
      (!dept || s.people.some((p) => p.id === id && p.dept === dept))
    )
  }
  const filters = personal ? (
    <TradeMonth {...{ s, month, currentMonth, setMonth }} />
  ) : (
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
                  {shortName(p.name)}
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
        [
          r.data.name, r.data.imei, code(r.kind, r.id), r.data.payment,
          r.data.condition, r.data.repairRequest,
          isAdmin(s) || r.kind === 'marketing_tasks' ? name(s, r.owner) : '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => String(b.data.at).localeCompare(String(a.data.at)))
  return {
    month,
    currentMonth,
    setMonth,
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
  const now = today()
  const periods = {
    today: now,
    month: now.slice(0, 7) + '-01',
    year: now.slice(0, 4) + '-01-01',
    all: '',
  }
  const selected = Object.entries(periods).find(([key, start]) =>
    f.start === start && f.end === (key === 'all' ? '' : now)
  )?.[0]
  return (
    <select
      aria-label="Khoảng thời gian"
      value={selected || ''}
      onChange={(e) => {
        const key = e.target.value as keyof typeof periods
        f.from(periods[key])
        f.to(key === 'all' ? '' : now)
      }}
    >
      <option disabled value="">Tùy chọn ngày</option>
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
function MonthlyTrades({ s, go, list, head, rows, month }: Props & {
  list: RecordData[]
  head: string[]
  rows: Row[]
  month: string
}) {
  const groups = new Map<number, { records: RecordData[]; rows: Row[] }>()
  list.forEach((record, i) => {
    const group = groups.get(record.owner) ?? { records: [], rows: [] }
    group.records.push(record)
    group.rows.push(rows[i])
    groups.set(record.owner, group)
  })
  const owners = [...groups.keys()].sort((a, b) => name(s, a).localeCompare(name(s, b), 'vi'))
  return (
    <section className="monthly-trades">
      <h3>Tháng {month.slice(5)} / {month.slice(0, 4)}</h3>
      {!owners.length && <p className="empty">Chưa có phiếu</p>}
      {owners.map((id) => {
        const { records, rows } = groups.get(id)!
        return (
          <details key={id} open={owners.length === 1}>
            <summary>
              <strong>{name(s, id)}</strong>
              <span>{records.length} phiếu · {money(sum(records))}</span>
            </summary>
            <Table head={head} rows={rows}
              open={(i) => go(records[i].kind + '/' + records[i].id)}
              rowClass={(i) => isDeviceComplete(records[i]) ? 'device-complete' : 'device-incomplete'}
            />
          </details>
        )
      })}
    </section>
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
  const personal = personalTrade(page)
  const grouped = personal && isAdmin(s)
  const f = useFilter(s, page === 'reports' ? today().slice(0, 7) + '-01' : '', personal)
  const k = key as Kind
  const list = f.records.filter((r) => r.kind === k)
  const employees = s.people.filter(
    (p) =>
      !p.deleted &&
      f.match(f.start || f.end, p.id) &&
      p.name.toLowerCase().includes(f.query.toLowerCase()),
  )
  const attendance = s.attendance.filter((a) => !a.deleted && f.match(a.day, a.owner))
  let head: string[], rows: Row[]
  let exportRows: Row[] | undefined, exportHead: string[] | undefined
  let open: ((i: number) => void) | undefined
  let rowClass: ((i: number) => string) | undefined
  if (key === 'performance') {
    head = [
      'Nhân viên',
      'Ngày công',
      'Máy bán',
      'Doanh số',
      'Máy thu',
      'Tiền thu',
      'Sửa chữa',
      'Quảng cáo',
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
        shortName(p.name),
        att.reduce((n, a) => n + days(a), 0),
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
      .map((p) => [shortName(p.name), p.username!, p.phone!, p.dept, states[p.state]])
  } else if (key === 'attendance') {
    head = attendanceHead
    rows = attendance.map((a) => attendanceRow(a, s))
    open = (i) => go('attendance/' + attendance[i].id)
  } else if (k !== 'marketing_tasks') {
    const columns = Object.entries(fields[k])
    head = ['Mã', 'Ngày', ...columns.map(([, field]) => field.label)]
    function deviceRows(excel: boolean) {
      return list.map(({ id, data }) => [
        code(k, id), dateVN(String(data.at)),
        ...columns.map(([key, field]) => {
          if (data[key] === undefined || data[key] === '') return key === 'payment' ? 'Chưa chọn' : '—'
          if (field.type === 'money') return excel ? total(data) : money(total(data))
          return data[key]
        }),
      ])
    }
    rows = deviceRows(false)
    exportRows = deviceRows(true)
    rowClass = (i) => isDeviceComplete(list[i]) ? 'device-complete' : 'device-incomplete'
    open = (i) => go(k + '/' + list[i].id)
  } else {
    head = ['Mã', 'Ngày', 'Công việc', 'Nhân viên', 'Nền tảng', 'Lượt xem', 'Trạng thái', 'Duyệt']
    rows = list.map((r) => [
      code(k, r.id), dateVN(String(r.data.at)), r.data.name, name(s, r.owner), r.data.platform,
      r.data.views || 0, r.data.status, r.confirmed ? 'Đã xác nhận' : 'Chờ duyệt',
    ])
    open = (i) => go(k + '/' + list[i].id)
  }
  if (isAdmin(s) && personalTrade(k)) {
    exportHead = ['Nhân viên', ...head]
    exportRows = exportRows!.map((row, i) => [name(s, list[i].owner), ...row])
  }
  if (k === 'marketing_tasks') {
    const cols = Object.keys(fields[k])
    exportHead = ['Mã', 'Nhân viên', ...cols.map((c) => fields[k][c].label), 'Đã xác nhận']
    exportRows = list.map((r) => [
      code(k, r.id), name(s, r.owner),
      ...cols.map((c) => r.data[c] ?? ''),
      r.confirmed ? 'Có' : 'Không',
    ])
  }
  const device = !!fields[k] && k !== 'marketing_tasks'
  const complete = device ? list.filter(isDeviceComplete).length : 0
  return (
    <div className="panel">
      <div className="filters report-filters">
        <div className="filter-search">
          {page === 'reports' && (
            <select
              aria-label="Loại báo cáo"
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
            <div className="search-box">
              <Search />
              <input
                aria-label="Tìm kiếm"
                placeholder={k === 'marketing_tasks' ? 'Tìm công việc…' : 'Tìm mã, tên máy, IMEI / Serial…'}
                type="search"
                value={f.query}
                onChange={(e) => f.search(e.target.value)}
              />
            </div>
          )}
        </div>
        {page !== 'repair_orders' && (
          <div className={personal ? 'trade-period' : 'filter-grid'}>
            {!personal && key !== 'staff' && range(f)}
            {f.filters}
            {key === 'staff' && f.options(states)}
            {k === 'marketing_tasks' && f.options(fields[k].status.type as string[])}
          </div>
        )}
        <div className="filter-actions">
          {personal && f.month !== f.currentMonth ? (
            <>
              <button className="month-now" onClick={() => f.setMonth('')}>Tháng này</button>
              <button className="primary" onClick={() => {
                f.setMonth('')
                go(page + '/new')
              }}>
                <Plus /> Tạo tháng này
              </button>
            </>
          ) : addButton}
          {isAdmin(s) && exportButton(reports[key as keyof typeof reports], exportHead ?? head, exportRows ?? rows)}
        </div>
      </div>
      {fields[k] && (
        <div className={device ? 'totals trade-summary-box' : 'row wrap totals'}>
          {k === 'marketing_tasks' ? (
            <>
              {count(list, 'views')} lượt xem · {count(list, 'interactions')} tương tác ·{' '}
              {count(list, 'leads')} khách tiềm năng · {money(count(list, 'cost'))}
            </>
          ) : (
            <>
              <div className="trade-summary">
                <span>{count(list, 'qty')} máy</span>
                <strong>{money(sum(list))}</strong>
              </div>
              <div className="device-legend">
                <span className="device-key device-complete">Đủ thông tin <b>{complete}</b></span>
                <span className="device-key device-incomplete">Thiếu thông tin <b>{list.length - complete}</b></span>
              </div>
            </>
          )}
        </div>
      )}
      {grouped ? (
        <MonthlyTrades key={f.month + f.query} {...{ s, go, list, head, rows }} month={f.month} />
      ) : (
        <Table
          key={key + f.month + f.query + f.start + f.end + f.status + f.who + f.dept}
          {...{ head, rows, open, rowClass }}
        />
      )}
    </div>
  )
}
const attendanceHead = ['Ngày', 'Nhân viên', 'Trạng thái']
function attendanceRow(a: Attendance, s: Snapshot) {
  return [dateVN(a.day), name(s, a.owner), days(a) ? 'Đã chấm công' : a.mark === marks[6] ? 'Chưa chấm công' : 'Nghỉ']
}
type Timed = Props & { send: Send; today: string }
function Punch({ s, send, today }: Pick<Timed, 's' | 'send' | 'today'>) {
  const row = s.attendance.find((a) => !a.deleted && a.owner === s.me.id && a.day === today.slice(0, 10))
  const present = row && days(row) > 0
  const off = row?.mark.startsWith('Nghỉ') && !present
  return (
    <div className="row wrap">
      <span role="status">{present ? 'Đã chấm công' : off ? 'Nghỉ' : 'Chưa chấm công'}</span>
      <button className="primary" disabled={present || off}
        onClick={() => send('punch', {}, 'Đã chấm công')}>
        <Clock3 /> Vào làm
      </button>
    </div>
  )
}
function MonthGrid({ month, setMonth, lastMonth, cell }: {
  month: string
  setMonth: (month: string) => void
  lastMonth?: string
  cell: (day: string, number: number, style?: React.CSSProperties) => React.ReactNode
}) {
  const [year, m] = month.split('-').map(Number)
  const offset = (new Date(year, m - 1, 1).getDay() + 6) % 7
  const length = new Date(year, m, 0).getDate()
  function move(delta: number) {
    const d = new Date(Date.UTC(year, m - 1 + delta, 1))
    setMonth(d.toISOString().slice(0, 7))
  }
  return (
    <>
      <div className="row between">
        <button aria-label="Tháng trước" onClick={() => move(-1)}><ChevronLeft /></button>
        <h3>Tháng {m} / {year}</h3>
        <button aria-label="Tháng sau" disabled={month === lastMonth} onClick={() => move(1)}><ChevronRight /></button>
      </div>
      <div className="calendar">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => <b key={d}>{d}</b>)}
        {Array.from({ length }, (_, i) => {
          const day = month + '-' + String(i + 1).padStart(2, '0')
          return cell(day, i + 1, i === 0 ? { gridColumnStart: offset + 1 } : undefined)
        })}
      </div>
    </>
  )
}

export function TeamAttendance({ s, today }: Pick<Timed, 's' | 'today'>) {
  const now = today.slice(0, 10)
  const [selected, select] = useState('')
  const day = selected || now
  const month = day.slice(0, 7)
  const rows = new Map<string, Map<number, Attendance>>()
  for (const row of s.attendance) {
    if (row.deleted || !row.day.startsWith(month)) continue
    const roster = rows.get(row.day) ?? new Map<number, Attendance>()
    roster.set(row.owner, row)
    rows.set(row.day, roster)
  }
  const employees = s.people.filter((p) => p.role === 'employee')
  function rosterFor(date: string) {
    const groups: string[][] = [[], [], []]
    const roster = rows.get(date)
    for (const p of employees) {
      const row = roster?.get(p.id)
      if (!row && (p.deleted || p.state !== 1 || (p.joined && p.joined > date))) continue
      if (row && days(row)) groups[0].push(shortName(p.name))
      else if (date < now || row?.mark.startsWith('Nghỉ')) groups[1].push(shortName(p.name))
      else groups[2].push(shortName(p.name))
    }
    return groups
  }
  const groups = rosterFor(day)
  return (
    <section className="panel team-attendance">
      <div>
        <MonthGrid month={month} lastMonth={now.slice(0, 7)}
          setMonth={(value) => select(value === now.slice(0, 7) ? '' : value + '-01')}
          cell={(date, number, style) => {
            const [present, absent] = date === day ? groups : date <= now ? rosterFor(date) : [[], []]
            return (
              <button key={date} style={style} disabled={date > now}
                aria-label={dateVN(date)} aria-pressed={date === day}
                aria-current={date === now ? 'date' : undefined}
                onClick={() => select(date === now ? '' : date)}>
                {number}
                {date <= now && (
                  <small>
                    <span className="present">✓{present.length}</span>
                    <span className="absent">×{absent.length}</span>
                  </small>
                )}
              </button>
            )
          }}
        />
      </div>
      <div aria-live="polite">
        <div className="row wrap between">
          <h3>Chấm công · {dateVN(day)}</h3>
          {day !== now && <button onClick={() => select('')}>Hôm nay</button>}
        </div>
        {['Đi làm', 'Nghỉ', 'Chưa chấm công'].map((label, i) => (
          <div className="team-line" key={label}>
            <strong>{label} ({groups[i].length})</strong>
            <span>{groups[i].join(', ') || '—'}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Calendar({ s, today, send }: Pick<Timed, 's' | 'send' | 'today'>) {
  const now = today.slice(0, 10)
  const [month, setMonth] = useState(now.slice(0, 7))
  const byDate = new Map(s.attendance
    .filter((a) => !a.deleted && a.owner === s.me.id && a.day.startsWith(month))
    .map((a) => [a.day, a]))
  return (
    <div className="panel personal-calendar">
      <div className="row wrap between">
        <h2>{dateVN(now)}</h2>
        <Punch {...{ s, send, today }} />
      </div>
      <MonthGrid {...{ month, setMonth }} cell={(day, number, style) => {
        const row = byDate.get(day)
        const present = !!row && days(row) > 0
        const absent = !present && (day < now || row?.mark.startsWith('Nghỉ'))
        const label = present ? 'Đi làm' : absent ? 'Nghỉ' : day === now ? 'Chưa chấm công' : ''
        return (
          <div key={day} style={style} aria-label={dateVN(day) + ' ' + label}
            className={day === now ? 'current-day' : ''}>
            {number}
            <strong className={present ? 'present' : 'absent'}>{present ? '✓' : absent ? '×' : ''}</strong>
          </div>
        )
      }} />
    </div>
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
        if (a && f.mark === marks[0] && a.start) {
          f.start = a.start.slice(0, 5)
          f.finish = a.finish?.slice(0, 5) || ''
        }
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
      <label>
        Trạng thái
        <select name="mark" defaultValue={a && days(a) ? marks[0] : a?.mark}>
          {[marks[0], marks[3], marks[4], marks[6]].map((m) => (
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
function Stats({ items }: { items: ([string, string | number] | null)[] }) {
  const attendance = items[0]?.[0] === 'Ngày công' || items[0]?.[0] === 'Nhân viên'
  const icons = attendance
    ? [Users, CalendarCheck, Clock3, CheckCircle2]
    : [ShoppingBag, Store, Wrench, Megaphone, ShoppingBag, Store, Clock3, CheckCircle2]
  return (
    <div className="stats">
      {items.map((item, i) => {
        if (!item) return null
        const [label, value] = item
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
  const employees = staff(s)
  const own = s.attendance.filter(
    (a) => !a.deleted && a.owner === s.me.id && a.day.startsWith(today.slice(0, 7)),
  )
  const work = f.records
  const sale = work.filter((r) => r.kind === 'sales'),
    buy = work.filter((r) => r.kind === 'purchases'),
    repair = work.filter((r) => r.kind === 'repair_orders'),
    marketing = work.filter((r) => r.kind === 'marketing_tasks')
  const dates = Array.from(new Set(sale.map((r) => String(r.data.at).slice(0, group)))).sort()
  const quick: Kind[] = ['sales', 'purchases', 'repair_orders', 'marketing_tasks']
  const repairsAllowed = !contactFor(s.me, 'repair_orders')
  const campaignsAllowed = !contactFor(s.me, 'marketing_tasks')
  return (
    <>
      {!admin && (
        <>
          <div className="welcome">
            <div>
              <h1>Xin chào, {shortName(s.me.name)}!</h1>
              <p>{s.me.dept} · {dateVN(today)}</p>
            </div>
            <Punch {...{ s, send, today }} />
          </div>
          <div className="row wrap quick">
            {quick.map((k) => (
              <button key={k} onClick={() => go(k + '/new')}>
                {contactFor(s.me, k) ? <LockKeyhole /> : <Plus />}
                {modules[k]}
              </button>
            ))}
          </div>
          <div className="panel">
            Tháng {today.slice(5, 7)} · <b>{own.reduce((n, a) => n + days(a), 0)} ngày công</b>
          </div>
        </>
      )}
      {admin && <h2>Báo cáo hoạt động</h2>}
      <div className="filters filter-grid">
        {range(f)}
        {f.filters}
      </div>
      <Stats
        items={[
          ['Máy bán', count(sale, 'qty')],
          ['Máy thu mua', count(buy, 'qty')],
          repairsAllowed ? ['Phiếu sửa chữa', repair.length] : null,
          campaignsAllowed ? ['Quảng cáo hoàn thành', marketing.filter((r) => r.data.status === 'Hoàn thành').length] : null,
          ['Doanh số bán', money(sum(sale))],
          ['Tiền thu mua', money(sum(buy))],
          repairsAllowed ? ['Tiền sửa chữa', money(sum(repair))] : null,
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
            values={employees.map((p) => [
              shortName(p.name),
              count(
                sale.filter((r) => r.owner === p.id),
                'qty',
              ),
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
                  {shortName(p.name)} · Đăng ký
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
