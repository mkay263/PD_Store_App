import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Moon,
  Sun,
  UserRound,
  LockKeyhole,
  Store,
  ShieldCheck,
  ShoppingBag,
  Wrench,
  ChartNoAxesCombined,
} from 'lucide-react'
import './style.css'
import { watchForUpdates } from './updates'
import { Workspace } from './Workspace'
import { departments, type Snapshot } from '../shared/model'
import { ConnectionAlert, PhotoPicker } from './mobile'
import { api, Toast, upload, Password } from './ui'
import illustration from './store.webp'
export function Brand() {
  return (
    <div className="brand">
      <i>
        <img width="44" height="44" src="/icon-180.png" alt="" />
      </i>
      PD Store
    </div>
  )
}
export function Theme() {
  const [dark, setDark] = useState(localStorage.theme === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.theme = dark ? 'dark' : 'light'
  }, [dark])
  return (
    <button
      className="theme icon"
      title={dark ? 'Chế độ sáng' : 'Chế độ tối'}
      onClick={() => setDark(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
}
function Login({ refresh }: { refresh: () => Promise<void> }) {
  const [mode, set] = useState('login')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const login = mode === 'login',
    register = mode === 'register',
    recover = mode === 'recover-admin'
  function change(m: string) {
    set(m)
    warn('')
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values: Record<string, FormDataEntryValue | undefined> = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    wait(true)
    warn('')
    try {
      if (register || recover) {
        if (values.password !== values.confirm) throw Error('Mật khẩu xác nhận không khớp.')
        delete values.confirm
      }
      if (register) {
        values.avatar = await upload(
          (values['camera-avatar'] as File)?.size ? values['camera-avatar']! : (values.avatar ?? null),
        )
        delete values['camera-avatar']
      }
      await api(mode, login ? { ...values, remember: values.remember === 'on' } : values)
      if (login) await refresh()
      else {
        change('login')
        Toast(
          register
            ? 'Đã đăng ký. Vui lòng chờ quản trị viên phê duyệt.'
            : recover ? 'Đã đặt lại mật khẩu. Hãy đăng nhập và tạo mã khôi phục mới.'
            : 'Nếu tài khoản hợp lệ, yêu cầu đã được gửi đến quản trị viên.',
        )
      }
    } catch (e: any) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="auth">
      <section className="hero">
        <Brand />
        <img src={illustration} alt="" />
        <div className="caption">
          <h2>Quản lý cửa hàng điện thoại</h2>
          <div>
            <span>
              <ShoppingBag />
              Bán hàng
            </span>
            <b />
            <span>
              <Store />
              Thu mua
            </span>
            <b />
            <span>
              <Wrench />
              Sửa chữa
            </span>
          </div>
        </div>
      </section>
      <section className="access">
        <div className="authHead">
          <Brand />
          <Theme />
        </div>
        <form key={mode} onSubmit={submit} aria-busy={busy}>
          {!login && (
            <button type="button" className="link back" onClick={() => change('login')}>
              <ArrowLeft />
              Quay lại đăng nhập
            </button>
          )}
          <h1>{login ? 'Đăng nhập' : register ? 'Đăng ký tài khoản' : recover ? 'Khôi phục tài khoản Admin' : 'Quên mật khẩu?'}</h1>
          <p>
            {login
              ? 'Chào mừng bạn trở lại PD Store!'
              : register
                ? 'Tài khoản cần được quản trị viên phê duyệt.'
                : recover
                  ? 'Nhập mã dùng một lần đã lưu trong mục Tài khoản của Admin.'
                  : 'Nhập tài khoản để yêu cầu quản trị viên cấp lại mật khẩu.'}
          </p>
          {register ? (
            <>
              <label>
                Họ và tên
                <input required name="name" autoComplete="name" />
              </label>
              <label>
                Số điện thoại
                <input required name="phone" type="tel" pattern="0[0-9]{9}" />
              </label>
              <label>
                Bộ phận
                <select name="dept">
                  {departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <div className="field">
                Ảnh đại diện (tùy chọn)
                <PhotoPicker name="avatar" />
              </div>
            </>
          ) : null}
          <label>
            {register ? 'Tên đăng nhập' : 'Tên đăng nhập hoặc số điện thoại'}
            <div className="input">
              <UserRound />
              <input
                required
                name={register ? 'username' : 'login'}
                placeholder={register ? 'Ví dụ: minh.nguyen' : 'Nhập tên đăng nhập hoặc số điện thoại'}
                autoComplete="username"
                pattern={register ? '[A-Za-z][a-zA-Z0-9_.\\-]{2,39}' : undefined}
              />
            </div>
          </label>
          {recover && (
            <label>
              Mã khôi phục Admin
              <input required name="code" autoComplete="off" maxLength={80} spellCheck={false}
                placeholder="Nhập mã đã lưu" />
            </label>
          )}
          {mode !== 'forgot' && <Password fresh={register || recover} />}
          {(register || recover) && <Password fresh confirm />}
          {login && (
            <div className="row between remember">
              <label>
                <input
                  type="checkbox"
                  name="remember"
                  defaultChecked={
                    window.matchMedia('(display-mode: standalone)').matches ||
                    !!(navigator as any).standalone
                  }
                />
                Ghi nhớ đăng nhập
              </label>
              <button type="button" className="link" onClick={() => change('forgot')}>
                Quên mật khẩu?
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary wide" disabled={busy}>
            {busy ? 'Đang xử lý…' : login ? 'Đăng nhập' : register ? 'Gửi đăng ký' : recover ? 'Đặt lại mật khẩu' : 'Gửi yêu cầu'}
            <ArrowRight />
          </button>
          {mode === 'forgot' && (
            <button type="button" className="link" onClick={() => change('recover-admin')}>
              Admin có mã khôi phục
            </button>
          )}
          {login && (
            <div className="signup">
              Chưa có tài khoản?{' '}
              <button type="button" className="link" onClick={() => change('register')}>
                Đăng ký ngay
              </button>
            </div>
          )}
        </form>
        <footer>
          <ShieldCheck />
          Hệ thống quản lý nội bộ PD Store
        </footer>
      </section>
    </div>
  )
}
function App() {
  useEffect(() => {
    if (import.meta.env.PROD) return watchForUpdates()
  }, [])
  const [data, set] = useState<Snapshot | null>()
  const [message, notify] = useState('')
  const [offline, failed] = useState(!navigator.onLine)
  const revision = React.useRef('')
  const sequence = React.useRef(0)
  async function refresh(quick = false) {
    const current = ++sequence.current
    try {
      const d = await api('state' + (quick ? '?rev=' + revision.current : ''))
      if (current !== sequence.current) return
      failed(false)
      revision.current = d.revision
      if (d.me) set(d)
    } catch (e: any) {
      if (current !== sequence.current) return
      if (e.status === 401) {
        failed(false)
        set(null)
        revision.current = ''
      } else failed(true)
    }
  }
  useEffect(() => {
    const toast = (e: Event) => notify((e as CustomEvent).detail)
    window.addEventListener('notice', toast)
    void refresh()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine && revision.current)
        void refresh(true)
    }, 30000)
    const lose = () => failed(true)
    const resume = () => {
      if (!document.hidden) void refresh(true)
    }
    window.addEventListener('offline', lose)
    window.addEventListener('pd-disconnected', lose)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    const focus = () => {
      if (revision.current) void refresh(true)
    }
    window.addEventListener('focus', focus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('offline', lose)
      window.removeEventListener('pd-disconnected', lose)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('focus', focus)
      window.removeEventListener('notice', toast)
    }
  }, [])
  useEffect(() => {
    if (!data?.me.id) return
    const events = new EventSource('/api/events')
    events.onmessage = (e) => {
      if (e.data !== revision.current) void refresh(true)
    }
    events.onerror = () => void refresh(true)
    return () => events.close()
  }, [data?.me.id])
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => notify(''), 4500)
      return () => clearTimeout(timer)
    }
  }, [message])
  return (
    <>
      {offline && <ConnectionAlert retry={() => void refresh()} />}
      {data ? (
        <Workspace key={data.me.id} {...data} reload={refresh} />
      ) : data === null ? (
        <Login refresh={refresh} />
      ) : (
        <div className="loading">
          <Brand />
        </div>
      )}
      {message && (
        <div role="status" className="toast" onClick={() => notify('')}>
          {message}
        </div>
      )}
    </>
  )
}
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(() => Toast('Không thể đăng ký dịch vụ thông báo.'))
}
createRoot(document.getElementById('root')!).render(<App />)
