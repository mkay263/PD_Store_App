import { database, addUser, check } from './db.ts'
check(
  process.env.ADMIN_USER && process.env.ADMIN_PHONE && process.env.ADMIN_PASSWORD,
  'Cần ADMIN_USER, ADMIN_PHONE và ADMIN_PASSWORD.',
)
const db = await database()
try {
  await db.transaction(async (q) => {
    await q('lock table profiles in share row exclusive mode')
    check(!(await q("select id from profiles where role='admin'")).length, 'Đã có quản trị viên.')
    const admin = await addUser(
      q,
      {
        name: process.env.ADMIN_NAME || 'Quản trị viên',
        username: process.env.ADMIN_USER,
        phone: process.env.ADMIN_PHONE,
        password: process.env.ADMIN_PASSWORD,
        dept: 'Bán hàng',
      },
      1,
      true,
    )
    await q(
      "insert into audit_logs(owner,message,target) values($1,'Khởi tạo quản trị viên','account')",
      [admin.id],
    )
  })
  console.log('Đã tạo quản trị viên.')
} finally {
  await db.close()
}
