// Vite changes these filenames when the bundled code or styles change.
function version(page: Document) {
  const script = page.querySelector('script[type="module"][src]')?.getAttribute('src')
  const style = page.querySelector('link[rel="stylesheet"]')?.getAttribute('href')
  return script && style ? script + '|' + style : null
}

function canReload() {
  if (document.hidden || !navigator.onLine) return false
  if (document.querySelector('dialog[open], [aria-busy="true"], form :focus')) return false
  return !Array.from(document.querySelectorAll<HTMLInputElement>('form input')).some(
    (input) => input.type !== 'checkbox' && input.value !== '',
  )
}

export function watchForUpdates() {
  const current = version(document)
  if (!current) return
  let checking = false
  const controller = new AbortController()
  async function check() {
    if (checking || !canReload()) return
    checking = true
    try {
      const response = await fetch('/', { cache: 'no-store', signal: controller.signal })
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return
      const next = version(new DOMParser().parseFromString(await response.text(), 'text/html'))
      // The user might have opened a form while Render was waking up.
      if (next && next !== current && canReload()) location.reload()
    } catch {
      // Keep the current page usable during a network outage or deploy.
    } finally {
      checking = false
    }
  }
  const options = { signal: controller.signal }
  window.addEventListener('pageshow', check, options)
  window.addEventListener('online', check, options)
  document.addEventListener('visibilitychange', check, options)
  const timer = window.setInterval(check, 5 * 60_000)
  return () => {
    controller.abort()
    clearInterval(timer)
  }
}
