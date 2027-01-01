import React, { useState } from 'react'
import { Eye, EyeOff, LockKeyhole, X, ChevronLeft, ChevronRight } from 'lucide-react'
export function Toast(detail: string) {
  window.dispatchEvent(new CustomEvent('notice', { detail }))
}
export async function api(path: string, body?: unknown) {
  if (!navigator.onLine) throw Error('Đang ngoại tuyến. Dữ liệu chưa được gửi.')
  const res = await fetch('/api/' + path, {
    cache: 'no-store',
    signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(90000) : undefined,
    ...(body === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => {
    window.dispatchEvent(new Event('pd-disconnected'))
    throw Error('Chưa nhận xác nhận từ máy chủ. Kiểm tra lại dữ liệu trước khi gửi lại.')
  })
  const result = await res.json().catch(() => {
    window.dispatchEvent(new Event('pd-disconnected'))
    throw Error('Máy chủ chưa xác nhận. Hãy kiểm tra dữ liệu trước khi thử lại.')
  })
  if (!res.ok || result.error)
    throw Object.assign(Error(result.error || 'Thao tác thất bại.'), { status: res.status })
  return result
}
export async function upload(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return undefined
  if (!file.type.startsWith('image/') || file.size > 12000000)
    throw Error('Vui lòng chọn ảnh dưới 12 MB.')
  const img = await createImageBitmap(file).catch(() => {
    throw Error('Máy không đọc được ảnh này. Thử chụp ảnh mới hoặc chọn JPEG.')
  })
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 1200 / Math.max(img.width, img.height))
  canvas.width = img.width * ratio
  canvas.height = img.height * ratio
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return canvas.toDataURL('image/jpeg', 0.78)
}
export function Password({
  fresh,
  confirm,
  current,
}: {
  fresh?: boolean
  confirm?: boolean
  current?: boolean
}) {
  const [show, toggle] = useState(false)
  return (
    <label>
      {confirm
        ? 'Xác nhận mật khẩu'
        : current
          ? 'Mật khẩu hiện tại'
          : fresh
            ? 'Mật khẩu mới'
            : 'Mật khẩu'}
      <div className="input">
        <LockKeyhole />
        <input
          required
          minLength={8}
          maxLength={128}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          type={show ? 'text' : 'password'}
          name={confirm ? 'confirm' : current ? 'current' : 'password'}
          placeholder={fresh ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
        />
        <button
          className="icon"
          type="button"
          title={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </label>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = React.useRef<HTMLDialogElement>(null)
  React.useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon" title="Đóng" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Table({
  head,
  rows,
  open,
  rowClass,
}: {
  head: string[]
  rows: React.ReactNode[][]
  open?: (i: number) => void
  rowClass?: (i: number) => string
}) {
  const [page, set] = useState(0)
  const last = Math.max(0, Math.ceil(rows.length / 10) - 1)
  const p = Math.min(page, last)
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(p * 10, p * 10 + 10).map((r, i) => (
              <tr
                key={i}
                className={[open && 'click', rowClass?.(p * 10 + i)].filter(Boolean).join(' ')}
                onClick={() => open?.(p * 10 + i)}
              >
                {r.map((value, j) => (
                  <td key={j}>{j === 0 && open ? <button className="link">{value}</button> : value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <p className="empty">Chưa có dữ liệu</p>
      ) : (
        <div className="row end">
          {rows.length} bản ghi{' '}
          <button className="icon" disabled={!p} onClick={() => set(p - 1)}>
            <ChevronLeft />
          </button>
          {p + 1} / {last + 1}
          <button className="icon" disabled={p === last} onClick={() => set(p + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  )
}
