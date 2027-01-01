import React, { useState, useEffect } from 'react'
import {
  LayoutDashboard,
  Users,
  Settings,
  ClipboardCheck,
  ShoppingBag,
  Store,
  Wrench,
  ChartNoAxesCombined,
  Megaphone,
  UserRound,
  LogOut,
  Bell,
  Plus,
  Menu,
  Clock3,
  ChevronRight,
  History,
  Trash2,
  CalendarDays,
  X,
  Check,
} from 'lucide-react'
import { Brand, Theme } from './main'
import { PhotoPicker, PushSettings } from './mobile'
import { Toast, api, upload, Password, Modal, Table } from './ui'
import {
  modules,
  shortName,
  noticeSeparator,
  notificationContent,
  kinds,
  contactFor,
  local,
  dateVN,
  code,
  requestNames,
  states,
  departments,
  type Profile,
  type Snapshot,
  type Activity,
  type Kind,
  type RecordData,
  type Attendance,
  type Shift,
  type Change,
} from '../shared/model'
import { WorkForm, Report, TeamAttendance, Calendar, Correction, Dashboard } from './Reports'
const pages = {
  home: 'Tổng quan',
  attendance: 'Chấm công',
  ...modules,
  staff: 'Nhân viên',
  requests: 'Phê duyệt',
  reports: 'Báo cáo',
  notifications: 'Thông báo',
  logs: 'Nhật ký',
  trash: 'Thùng rác',
  account: 'Tài khoản',
  settings: 'Cài đặt',
}
const icons = {
  home: LayoutDashboard,
  attendance: Clock3,
  sales: ShoppingBag,
  purchases: Store,
  repair_orders: Wrench,
  marketing_tasks: Megaphone,
  staff: Users,
  requests: ClipboardCheck,
  reports: ChartNoAxesCombined,
  notifications: Bell,
  logs: History,
  trash: Trash2,
  account: UserRound,
  settings: Settings,
}
type Page = keyof typeof pages
export type Go = (target: string) => void
export type Send = (action: string, values?: any, message?: string) => Promise<boolean>
type Popup = { day?: string; kind: string; id?: number; edit?: boolean }
export function Activities({
  items,
  people,
  go,
  read,
}: {
  items: Activity[]
  people: Profile[]
  go: Go
  read?: Send
}) {
  const [limit, set] = useState(12)
  return (
    <>
      {items.slice(0, limit).map((a) => {
        const { actor, text } = notificationContent(
          a.author || people.find((p) => p.id === a.owner)?.name || '', a.message, a.target,
        )
        return (
          <button
            key={a.id}
            className={'activity ' + (a.seen === false ? 'unread' : '')}
            onClick={() => {
              if (read && !a.seen) void read('read', { id: a.id }, '')
              go(a.target)
            }}
          >
            <i>{actor.slice(-1)}</i>
            <div>
              <strong>{actor}</strong>{noticeSeparator}{text}
              <small>
                {dateVN(local(new Date(a.at)))} · {local(new Date(a.at)).slice(11, 16)}
              </small>
            </div>
            <ChevronRight />
          </button>
        )
      })}
      {!items.length && <p className="empty">Chưa có hoạt động</p>}
      {items.length > limit && (
        <button className="link" onClick={() => set(limit + 20)}>
          Xem thêm
        </button>
      )}
    </>
  )
}
export function Workspace(s: Snapshot & { reload: () => Promise<void> }) {
  const { me, people, records, requests, attendance, notifications, shifts, logs, reload } = s
  const [page, nav] = useState<Page>('home')
  const [open, drawer] = useState(false)
  const [popup, show] = useState<Popup>()
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [clearThrough, confirmClear] = useState<number>()
  const [arming, arm] = useState<{ kind: string; id: number; value: boolean } | null>(null)
  const [today, clock] = useState(local())
  useEffect(() => {
    const timer = setInterval(() => clock(local()), 1000)
    return () => clearInterval(timer)
  }, [])
  const admin = me.role === 'admin'
  useEffect(() => {
    const inbox = () => go('notifications')
    const handle = (e: MessageEvent) => {
      if (e.data === 'open-inbox') inbox()
    }
    if (location.search === '?inbox=1' && !me.forced) {
      history.replaceState(null, '', '/')
      inbox()
    }
    navigator.serviceWorker?.addEventListener('message', handle)
    return () => navigator.serviceWorker?.removeEventListener('message', handle)
  }, [me.forced])
  const menu = (Object.keys(pages) as Page[]).filter(
    (k) => admin || !['staff', 'requests', 'reports', 'logs', 'settings', 'trash'].includes(k),
  )
  function close() {
    show(undefined)
    warn('')
    arm(null)
    confirmClear(undefined)
  }
  function go(target: string) {
    drawer(false)
    close()
    const [part, ref, edit] = target.split('/')
    const key = part as Page
    if (!menu.includes(key)) {
      if (key === 'staff') nav('account')
      return
    }
    nav(key)
    if (contactFor(me, key)) return
    window.scrollTo(0, 0)
    if (key === 'attendance' && ref?.includes('-')) {
      show({ kind: key, day: ref })
      return
    }
    if (ref)
      show({
        kind: key,
        day: ref === 'new' ? edit : undefined,
        id: Number(ref) || undefined,
        edit: !!edit || ref === 'new',
      })
  }
  async function send(action: string, values?: any, message = 'Đã lưu thay đổi') {
    if (busy) return false
    setBusy(true)
    warn('')
    try {
      await api(action, values || {})
      await reload()
      if (action !== 'read') close()
      if (message) Toast(message)
      return true
    } catch (e: any) {
      if (popup || arming || clearThrough || me.forced) warn(e.message)
      else Toast(e.message)
      if (e.status === 401) void reload()
      return false
    } finally {
      setBusy(false)
    }
  }
  const unread = notifications?.filter((a) => !a.seen).length
  const pending = people?.filter((p) => !p.deleted && p.state === 0).length
  const waiting = requests?.filter((r) => r.state === 'Chờ duyệt').length
  const kind = popup?.kind as Kind
  const current = records?.find((r) => r.kind === kind && r.id === popup?.id)
  const a = attendance?.find((r) => r.id === popup?.id)
  const p = people?.find((r) => r.id === popup?.id)
  const sh = shifts?.find((r) => r.id === popup?.id)
  const name = (id: number) => shortName(people.find((p) => p.id === id)?.name || 'Đã xóa')
  function archive(k: string, id: number, value = true) {
    arm({ kind: k, id, value })
  }
  const logout = (
    <button onClick={() => send('logout', {}, '')}>
      <LogOut />
      Đăng xuất
    </button>
  )
  const account = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget))
        if (f.confirm !== f.password) return Toast('Mật khẩu không khớp.')
        const form = e.currentTarget
        void send('password', f).then((ok) => {
          if (ok) form.reset()
        })
      }}
    >
      <h2>{me.forced ? 'Đặt mật khẩu mới' : 'Đổi mật khẩu'}</h2>
      <Password current />
      <Password fresh />
      <Password fresh confirm />
      <button className="primary">Đổi mật khẩu</button>
    </form>
  )
  if (me.forced)
    return (
      <div className="loading">
        <div className="panel">
          {account}
          <p role="alert">{error}</p>
          {logout}
        </div>
      </div>
    )
  const contact = contactFor(me, page)
  const add =
    (kinds.includes(page as Kind) && !contact) ||
    (admin && ['staff', 'settings'].includes(page))
  const addButton = add && (
    <button className="primary" onClick={() => go(page + '/new')}>
      <Plus />
      {page === 'staff'
        ? 'Thêm nhân viên'
          : page === 'settings'
            ? 'Thêm ca'
            : 'Tạo mới'}
    </button>
  )
  return (
    <div className="shell" aria-busy={busy}>
      {open && <div className="shade" onClick={() => drawer(false)} />}
      <aside className={open ? 'open' : ''}>
        <Brand />
        <nav>
          {menu.map((k) => {
            const Icon = icons[k]
            const count =
              k === 'notifications' ? unread : k === 'requests' ? waiting : k === 'staff' ? pending : 0
            return (
              <button key={k} className={page === k ? 'selected' : ''} onClick={() => go(k)}>
                <Icon />
                {pages[k]}
                {!!count && <em>{count}</em>}
              </button>
            )
          })}
        </nav>
        {logout}
      </aside>
      <main>
        <header className="top">
          <button title="Menu" className="icon mobile" onClick={() => drawer(true)}>
            <Menu />
          </button>
          <h2>{pages[page]}</h2>
          <div className="row">
            <Theme />
            <button className="icon bell" title="Thông báo" onClick={() => go('notifications')}>
              <Bell />
              {!!unread && <em>{unread}</em>}
            </button>
            <button className="person" onClick={() => go('account')}>
              {me.avatar ? <img src={me.avatar} /> : <i>{shortName(me.name)[0]}</i>}
              <div>
                {shortName(me.name)}
                <small>{admin ? 'Quản trị viên' : me.dept}</small>
              </div>
            </button>
          </div>
        </header>
        <article key={page}>
          {page === 'home' && <Dashboard s={s} go={go} today={today} send={send} />}
          {page === 'attendance' && (admin
            ? <TeamAttendance {...{ s, today }} />
            : <Calendar {...{ s, today, send }} />)}
          {contact ? (
            <div role="alert" className="panel empty">
              <h2>{contact}</h2>
            </div>
          ) : (page === 'reports' || kinds.includes(page as Kind)) && (
            <Report {...{ s, go, page, addButton }} />
          )}
          {page === 'staff' && <Staff {...{ people, go, addButton }} />}
          {page === 'requests' && (
            <div className="panel">
              <h2>Yêu cầu của nhân viên</h2>
              {requests.map((r) => (
                <div key={r.id} className="entry">
                  <div>
                    <b>
                      {name(r.owner)} · {requestNames[r.kind]}
                    </b>
                    <p>
                      {r.kind === 'attendance'
                        ? dateVN(String(r.data.day)) + ' · ' + r.data.mark
                        : r.kind === 'edit'
                          ? r.target
                          : ''}{' '}
                      {r.data.note}
                    </p>
                  </div>
                  {r.kind === 'edit' && <button onClick={() => go(r.target)}>Xem</button>}
                  {r.state === 'Chờ duyệt' ? (
                    <>
                      <button onClick={() => send('review', { id: r.id, approve: false })}>
                        Từ chối
                      </button>
                      {r.kind === 'password' ? (
                        <button className="primary" onClick={() => go('staff/' + r.owner + '/reset')}>
                          Cấp lại
                        </button>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => send('review', { id: r.id, approve: true })}
                        >
                          Duyệt
                        </button>
                      )}
                    </>
                  ) : (
                    r.state
                  )}
                </div>
              ))}
              {!requests.length && <p>Chưa có yêu cầu</p>}
            </div>
          )}
          {page === 'notifications' && (
            <div className="panel">
              <PushSettings />
              <div className="row wrap inbox-actions">
                <button className="link" disabled={!unread || busy}
                  onClick={() => send('read', {}, 'Đã đọc tất cả')}>
                  <Check /> Đánh dấu đã đọc tất cả
                </button>
                <button className="danger" disabled={!notifications.length || busy}
                  onClick={() => confirmClear(notifications[0].id)}>
                  <Trash2 /> Xóa tất cả thông báo
                </button>
              </div>
              <Activities people={people} items={notifications} go={go} read={send} />
              {clearThrough !== undefined && (
                <Modal title="Xóa tất cả thông báo?" close={close}>
                  <p>Bạn có chắc muốn xóa tất cả thông báo trong hộp thư của mình? Thao tác này không thể hoàn tác.</p>
                  <div className="row end">
                    <button onClick={close}>Hủy</button>
                    <button className="danger" disabled={busy} onClick={() =>
                      send('clear-notifications', { through: clearThrough }, 'Đã xóa tất cả thông báo')
                    }>
                      Xác nhận xóa
                    </button>
                  </div>
                  {error && <p role="alert">{error}</p>}
                </Modal>
              )}
            </div>
          )}
          {page === 'logs' && (
            <div className="panel">
              <Activities people={people} items={logs} go={go} />
            </div>
          )}
          {page === 'account' && (
            <div className="panel compact">
              <h2>{shortName(me.name)}</h2>
              <p>
                {me.username} · {me.phone} · {me.dept}
              </p>
              <PersonalSettings {...{ me, send }} />
              {account}
            </div>
          )}
          {page === 'settings' && (
            <div className="panel">
              <div className="row between">
                <h2>Ca làm việc</h2>
                {addButton}
              </div>
              {shifts.map((t) => (
                <div className="entry" key={t.id}>
                  <strong>{t.name}</strong>
                  {t.start.slice(0, 5)} – {t.finish.slice(0, 5)}
                  <button onClick={() => go('settings/' + t.id)}>Sửa ca</button>
                </div>
              ))}
            </div>
          )}
          {page === 'trash' && (
            <div className="panel">
              {[
                ...people
                  .filter((p) => p.deleted)
                  .map((p) => ({ kind: 'profiles', id: p.id, name: shortName(p.name) })),
                ...records
                  .filter((r) => r.deleted)
                  .map((r) => ({
                    kind: r.kind,
                    id: r.id,
                    name: code(r.kind, r.id) + ' · ' + r.data.name,
                  })),
                ...attendance
                  .filter((r) => r.deleted)
                  .map((r) => ({
                    kind: 'attendance',
                    id: r.id,
                    name: name(r.owner) + ' · ' + dateVN(r.day),
                  })),
              ].map((t) => (
                <div className="entry" key={t.kind + t.id}>
                  {t.name}
                  <button onClick={() => archive(t.kind, t.id, false)}>Khôi phục</button>
                </div>
              ))}
              {!people.some((p) => p.deleted) &&
                !records.some((r) => r.deleted) &&
                !attendance.some((r) => r.deleted) && <p>Thùng rác trống</p>}
            </div>
          )}
        </article>
        <div className="dock">
          {(['home', 'attendance', 'sales', 'purchases', 'repair_orders'] as Page[]).map((k) => {
            const Icon = icons[k]
            return (
              <button className={page === k ? 'selected' : ''} key={k} onClick={() => go(k)}>
                <Icon />
                {pages[k]}
              </button>
            )
          })}
          <button onClick={() => drawer(true)}>
            <Menu />
            Thêm
          </button>
        </div>
      </main>
      {!contact && (popup || arming) && (
        <Modal
          title={
            arming
              ? arming.value
                ? 'Xóa dữ liệu?'
                : 'Khôi phục dữ liệu?'
              : page === 'staff'
                ? (p ? shortName(p.name) : 'Thêm nhân viên')
                : page === 'settings'
                  ? 'Thiết lập ca'
                  : page === 'attendance'
                    ? admin
                      ? 'Cập nhật công'
                      : 'Yêu cầu điều chỉnh'
                    : current
                      ? code(kind, current.id)
                      : 'Thêm · ' + pages[page]
          }
          close={close}
        >
          {arming ? (
            <>
              <p>
                {arming.value
                  ? 'Dữ liệu sẽ được chuyển vào thùng rác.'
                  : 'Dữ liệu sẽ xuất hiện trở lại trong danh sách.'}
              </p>
              <div className="row end">
                <button onClick={() => arm(null)}>Hủy</button>
                <button className="primary" onClick={() => send('archive', arming)}>
                  Xác nhận
                </button>
              </div>
            </>
          ) : popup?.id &&
            !(page === 'staff'
              ? p
              : page === 'attendance'
                ? a
                : page === 'settings'
                  ? sh
                  : current && !current.deleted) ? (
            <p>Bản ghi không còn khả dụng.</p>
          ) : page === 'staff' ? (
            <Employee {...{ p, send, shifts, archive }} />
          ) : page === 'settings' ? (
            <ShiftForm {...{ sh, send }} />
          ) : page === 'attendance' ? (
            <Correction {...{ s, a, send, archive, day: popup?.day }} />
          ) : (
            <WorkForm
              key={String(popup?.edit)}
              {...{ s, kind, current, send, archive, go, edit: !!popup?.edit }}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  )
}
function PersonalSettings({ me, send }: { me: Profile; send: Send }) {
  const [editing, edit] = useState(false)
  const [code, display] = useState('')
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    wait(true)
    warn('')
    try {
      const photo = form.get('camera-avatar') as File
      const avatar = await upload(photo?.size ? photo : form.get('avatar'))
      const ok = await send('personal-info', {
        name: form.get('name'), phone: form.get('phone'), current: form.get('current'), avatar,
      }, 'Đã cập nhật thông tin cá nhân')
      if (ok) edit(false)
    } catch (e: any) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  async function issue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const form = e.currentTarget
    wait(true)
    warn('')
    try {
      const result = await api('recovery-code', { current: new FormData(form).get('current') })
      form.reset()
      display(result.code)
    } catch (e: any) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button className="link" onClick={() => { warn(''); edit(true) }}>Chỉnh sửa thông tin cá nhân</button>
      {editing && (
        <Modal title="Thông tin cá nhân" close={() => edit(false)}>
          <form onSubmit={save}>
            <label>Họ và tên<input name="name" required maxLength={80} defaultValue={me.name} autoComplete="name" /></label>
            <label>Số điện thoại<input name="phone" type="tel" pattern="0[0-9]{9}" required defaultValue={me.phone} /></label>
            <div className="field">
              Ảnh đại diện
              {me.avatar && <img className="avatar" src={me.avatar} alt="Ảnh hiện tại" />}
              <PhotoPicker name="avatar" />
            </div>
            <Password current />
            {error && <p role="alert">{error}</p>}
            <div className="row end">
              <button type="button" onClick={() => edit(false)}>Hủy</button>
              <button className="primary" disabled={pending}>Lưu thông tin</button>
            </div>
          </form>
        </Modal>
      )}
      {me.role === 'admin' && (
        <details className="recovery">
          <summary>Khôi phục mật khẩu Admin</summary>
          <p>Tạo và lưu mã ở nơi riêng tư trước khi quên mật khẩu. Mỗi mã chỉ dùng một lần. Tạo mã mới sẽ thay thế mã cũ.</p>
          <form onSubmit={issue}>
            <Password current />
            <button disabled={pending}>Tạo mã khôi phục</button>
            {!editing && error && <p role="alert">{error}</p>}
          </form>
          {code && (
            <Modal title="Lưu mã khôi phục" close={() => display('')}>
              <p>Mã chỉ hiện lần này. Khi quên mật khẩu, chọn Quên mật khẩu → Admin có mã khôi phục.</p>
              <textarea aria-label="Mã khôi phục" readOnly value={code} onFocus={(e) => e.target.select()} />
              <button className="primary" onClick={() => display('')}>Đã lưu mã</button>
            </Modal>
          )}
        </details>
      )}
    </>
  )
}

function Staff({ people, go, addButton }: { people: Profile[]; go: Go; addButton: React.ReactNode }) {
  const [search, set] = useState(''),
    [dept, filter] = useState(''),
    [state, status] = useState('')
  const rows = people.filter(
    (p) =>
      !p.deleted &&
      [p.name, p.username, p.phone].join(' ').toLowerCase().includes(search.toLowerCase()) &&
      (!dept || p.dept === dept) &&
      (!state || states[p.state] === state),
  )
  return (
    <div className="panel">
      <div className="filters">
        <input
          type="search"
          placeholder="Tìm nhân viên"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
        <select onChange={(e) => filter(e.target.value)}>
          <option value="">Mọi bộ phận</option>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select onChange={(e) => status(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {states.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        {addButton}
      </div>
      <Table
        head={['Họ tên', 'Tài khoản', 'Điện thoại', 'Bộ phận', 'Trạng thái']}
        rows={rows.map((p) => [
          shortName(p.name),
          p.username,
          p.phone,
          p.role === 'admin' ? 'Quản trị viên' : p.dept,
          states[p.state],
        ])}
        open={(i) => go(rows[i].role === 'admin' ? 'account' : 'staff/' + rows[i].id)}
      />
    </div>
  )
}
function Employee({
  p,
  send,
  shifts,
  archive,
}: {
  p?: Profile
  send: Send
  shifts: Shift[]
  archive: (kind: string, id: number) => void
}) {
  const [dept, set] = useState(p?.dept || departments[0])
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const f = Object.fromEntries(new FormData(e.currentTarget))
          void (p
            ? send('profile', {
                ...f,
                id: p.id,
                shift: Number(f.shift),
                tech: !!p.tech,
                state: Number(f.state),
              })
            : send('employee', f))
        }}
      >
        {p && (
          <div className="row">
            {p.avatar && <img className="avatar" src={p.avatar} />}
            {p.username} · {p.phone}
          </div>
        )}
        <label>
          Họ tên
          <input required name="name" defaultValue={p?.name} />
        </label>
        {!p && (
          <>
            <label>
              Tên đăng nhập
              <input required name="username" />
            </label>
            <label>
              Điện thoại
              <input required name="phone" type="tel" />
            </label>
            <Password fresh />
          </>
        )}
        <label>
          Bộ phận
          <select name="dept" value={dept} onChange={(e) => set(e.target.value)}>
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        {p && (
          <>
            <label>
              Trạng thái
              <select defaultValue={p.state} name="state">
                {states.map((d, i) => (
                  <option value={i} key={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ca làm việc
              <select name="shift" defaultValue={p.shift}>
                {shifts.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <button className="primary">{p ? 'Lưu thông tin' : 'Tạo nhân viên'}</button>
      </form>
      {p && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send('reset', { id: p.id, password: new FormData(e.currentTarget).get('password') })
          }}
        >
          <h3>Cấp lại mật khẩu</h3>
          <Password fresh />
          <button>Cấp mật khẩu tạm</button>
          <button type="button" className="danger" onClick={() => archive('profiles', p.id)}>
            Xóa nhân viên
          </button>
        </form>
      )}
    </>
  )
}
function ShiftForm({ sh, send }: { sh?: Shift; send: Send }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void send('shift', { id: sh?.id, ...Object.fromEntries(new FormData(e.currentTarget)) })
      }}
    >
      <label>
        Tên ca
        <input name="name" defaultValue={sh?.name} required />
      </label>
      <label>
        Vào làm
        <input type="time" name="start" required defaultValue={sh?.start.slice(0, 5)} />
      </label>
      <label>
        Tan làm
        <input type="time" name="finish" required defaultValue={sh?.finish.slice(0, 5)} />
      </label>
      <button className="primary">Lưu ca</button>
    </form>
  )
}
