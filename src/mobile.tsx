import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, ImagePlus } from 'lucide-react'
import { api, Toast } from './ui'

export function PhotoPicker({ name }: { name: string }) {
  const [filename, set] = useState('')
  return (
    <span className="picker">
      {['camera', 'gallery'].map((kind) => (
        <label key={kind}>
          {kind === 'camera' ? (
            <>
              <Camera />
              Chụp ảnh
            </>
          ) : (
            <>
              <ImagePlus />
              Chọn ảnh
            </>
          )}
          <input
            type="file"
            accept="image/*"
            capture={kind === 'camera' ? 'environment' : undefined}
            name={kind === 'camera' ? 'camera-' + name : name}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              if (!file) return
              const other = e.currentTarget.form?.elements.namedItem(
                kind === 'camera' ? name : 'camera-' + name,
              )
              if (other instanceof HTMLInputElement) other.value = ''
              set(file.name)
            }}
          />
        </label>
      ))}
      {filename && <small>{filename}</small>}
    </span>
  )
}

export function PushSettings() {
  const supported = !!navigator.serviceWorker && 'PushManager' in window && 'Notification' in window
  const [active, set] = useState(false)
  const [pending, wait] = useState(false)
  const [registration, register] = useState<ServiceWorkerRegistration>()
  const [publicKey, load] = useState('')
  const [error, warn] = useState('')
  useEffect(() => {
    if (!supported) return
    let alive = true
    void Promise.all([navigator.serviceWorker.ready, api('push-key', {})])
      .then(async ([reg, key]) => {
        const sub = await reg.pushManager.getSubscription()
        if (!alive) return
        register(reg)
        load(key.publicKey)
        set(!!sub && Notification.permission === 'granted' && key.enabled)
      })
      .catch(() => warn('Không tải được cấu hình thông báo. Hãy mở lại trang.'))
    return () => {
      alive = false
    }
  }, [supported])
  async function toggle() {
    if (!registration) return
    wait(true)
    warn('')
    try {
      if (active) {
        await api('push-off', {})
        set(false)
        await (await registration.pushManager.getSubscription())?.unsubscribe()
      } else {
        const permission = await Notification.requestPermission()
        if (permission !== 'granted')
          throw Error('Hãy cho phép PD Store gửi thông báo trong Cài đặt của máy.')
        const manager = registration.pushManager
        const existing = await manager.getSubscription()
        if (existing) await existing.unsubscribe()
        const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='), (c) =>
          c.charCodeAt(0),
        )
        const sub = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
        await api('push-on', sub.toJSON())
        set(true)
      }
    } catch (e: any) {
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="push">
      <h3>Thông báo trên thiết bị</h3>
      {supported && <p>Tên nhân viên, mã phiếu, tên máy và giá có thể hiện trên màn hình khóa.</p>}
      {supported ? (
        <>
          <button
            className={active ? '' : 'primary'}
            disabled={pending || !registration}
            onClick={toggle}
          >
            {pending
              ? 'Đang cập nhật…'
              : active
                ? 'Tắt thông báo trên máy này'
                : 'Bật thông báo trên máy này'}
          </button>
          {active && (
            <button
              onClick={async () => {
                try {
                  await api('push-test', {})
                  Toast('Đã tạo thông báo thử. Hãy kiểm tra trên điện thoại.')
                } catch (e: any) {
                  warn(e.message)
                }
              }}
            >
              Gửi thử
            </button>
          )}
        </>
      ) : (
        <p>
          Trên iPhone từ iOS 16.4, dùng Safari → Chia sẻ → Thêm vào màn hình chính. Mở PD Store từ biểu
          tượng vừa thêm để bật thông báo.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

export function ConnectionAlert({ retry }: { retry: () => void }) {
  const [target, setTarget] = useState<Element>(document.body)
  useEffect(() => {
    const update = () => setTarget(document.querySelector('dialog[open]') || document.body)
    const observer = new MutationObserver(update)
    observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['open'] })
    update()
    return () => observer.disconnect()
  }, [])
  return createPortal(
    <button type="button" role="alert" className="offline" onClick={retry}>
      Mất kết nối · Kiểm tra lại
    </button>,
    target,
  )
}
