import { database, check } from './db.ts'
check(process.env.DATABASE_URL, 'Thiết lập DATABASE_URL trước khi tạo lược đồ trực tuyến.')
const db = await database()
try {
  await db.migrate()
  console.log('Đã tạo lược đồ PD Store.')
} finally {
  await db.close()
}
