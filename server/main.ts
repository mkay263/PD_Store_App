import express from 'express'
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
  } catch (error) {
    await db.close()
    throw error
  }
}
const app = appFor(db, production)
app.get('/healthz', (_, res) => res.sendStatus(200))
if (production && process.env.TRUST_PROXY_HOPS)
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS))
if (production || process.argv.includes('--preview')) {
  app.use(express.static('dist'))
  app.get('/{*path}', (_, res) => res.sendFile('index.html', { root: 'dist' }))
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
