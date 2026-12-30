import { database, check } from './db.ts'
import { createAdmin } from './setup.ts'
check(
  process.env.ADMIN_USER && process.env.ADMIN_PHONE && process.env.ADMIN_PASSWORD,
  'Cần ADMIN_USER, ADMIN_PHONE và ADMIN_PASSWORD.',
)
const db = await database()
try {
  await db.transaction((q) => createAdmin(q, process.env))
  console.log('Đã tạo quản trị viên.')
} finally {
  await db.close()
}
