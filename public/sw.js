// Offline fallback for navigation only. Never store credentials, API responses or customer images.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const r = event.request
  if (r.mode !== 'navigate' || !['/', '/index.html'].includes(new URL(r.url).pathname)) return
  event.respondWith(
    fetch(r, { cache: 'no-store' }).catch(
      () =>
        new Response(
          `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PD Store</title><body style="font:17px system-ui;text-align:center;padding:24vh 8%;color:#153058"><h2>PD Store</h2><p>Mất kết nối Internet. Hãy kết nối lại để tải dữ liệu.</p><a href="/">Thử lại</a><script>window.ononline=()=>location.reload()</script></body></html>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
        ),
    ),
  )
})
self.addEventListener('push', (event) => {
  const notice = event.data?.json()
  event.waitUntil(
    self.registration.showNotification('PD Store', {
      body: notice?.body || 'Bạn có thông báo mới. Mở PD Store để xem chi tiết.',
      icon: '/icon-192.png',
      tag: notice?.id ? 'pd-' + notice.id : 'pd-inbox',
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const [client] = (
        await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      ).filter((c) => new URL(c.url).pathname === '/')
      if (client) {
        await client.focus()
        client.postMessage('open-inbox')
        return
      }
      await self.clients.openWindow('/?inbox=1')
    })(),
  )
})
