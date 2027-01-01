import express from 'express'
import { setupPush, pushDelivery } from './push.ts'
import { database } from './db.ts'
import { appFor } from './app.ts'
import { prepareStore } from './setup.ts'
const production = process.argv.includes('--production')
if (production && process.argv.includes('--sample'))
  throw Error('Dữ liệu mẫu chỉ dùng trong chế độ cục bộ.')
const db = await database(process.argv.includes('--sample') ? '.local/demo' : undefined)
if (production) {
  try {
    await prepareStore(db, process.env)
    await db.migrate()
  } catch (error) {
    await db.close()
    throw error
  }
}
await setupPush(db)
const app = appFor(db, production)
const origin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL
if (origin?.startsWith('https://')) {
  const deliver = pushDelivery(db, new URL(origin).origin)
  app.locals.deliver = deliver
  void deliver()
  setInterval(deliver, 60000).unref()
}
app.get('/healthz', (_, res) => res.sendStatus(200))
if (production && process.env.TRUST_PROXY_HOPS)
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS))
if (production || process.argv.includes('--preview')) {
  app.use(
    express.static('dist', {
      setHeaders(res, file) {
        if (file.endsWith('index.html') || file.endsWith('sw.js') || file.endsWith('.webmanifest'))
          res.setHeader('Cache-Control', 'no-store')
      },
    }),
  )
  app.get('/{*path}', (_, res) =>
    res.set('Cache-Control', 'no-store').sendFile('index.html', { root: 'dist' }),
  )
} else {
  const { createServer } = await import('vite')
  app.use(
    (
      await createServer({
        server: {
          middlewareMode: true,
          fs: { deny: ['**/.local/**', '**/.env*', '**/.git/**', '**/server/**'] },
        },
        appType: 'spa',
      })
    ).middlewares,
  )
}
const port = Number(process.env.PORT || 3000)
const server = app.listen(port, production ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('PD Store · http://127.0.0.1:' + port),
)
process.on('SIGINT', () => {
  server.close()
  void db.close()
})
