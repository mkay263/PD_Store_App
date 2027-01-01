import { database, addUser } from './db.ts'
import { saveRecord, publicProfile, adjust } from './work.ts'
import { local, marks } from '../shared/model.ts'
const db = await database('.local/demo')
try {
  await db.transaction(async (q) => {
    if ((await q('select id from profiles')).length) return
    const password = 'DemoStore2026!'
    const users = ['Quản lý', 'Nguyễn Minh An', 'Đỗ Thu Trang', 'Lê Quốc Huy', 'Phạm Mai Chi']
    const logins = ['admin', 'sale', 'sale2', 'tech', 'marketing']
    await q('alter sequence profiles_id_seq restart with 1')
    for (const [i, name] of users.entries()) {
      await addUser(
        q,
        {
          name,
          username: logins[i],
          phone: '090000000' + i,
          password,
          dept: i === 3 ? 'Kỹ thuật' : i === 4 ? 'Marketing' : 'Bán hàng',
        },
        1,
        i === 0,
      )
    }
    await q("update profiles set tech=true where username='tech'")
    const [admin] = await q('select ' + publicProfile + ' from profiles where id=1')
    const at = local().slice(0, 16)
    for (let i = 0; i < 6; i++) {
      const data = {
        name: ['iPhone 16 Pro', 'Galaxy S25', 'iPhone 15', 'Oppo Reno 13', 'iPhone 14', 'Xiaomi 14'][i],
        imei: 'DEMO' + i,
        condition: i < 3 ? 'Máy mới, nguyên hộp' : 'Máy cũ, xước nhẹ ở viền',
        payment: 'Tiền mặt',
        price: 12500000 - i * 1200000,
      }
      const owner = i < 3 ? 2 + (i % 2) : 2
      const [seller] = await q('select ' + publicProfile + ' from profiles where id=$1', [owner])
      await saveRecord(q, seller, {
        kind: i < 3 ? 'sales' : 'purchases',
        data,
      })
    }
    const [technician] = await q('select ' + publicProfile + ' from profiles where id=4')
    await saveRecord(q, technician, {
      kind: 'repair_orders',
      data: {
        name: 'iPhone 13',
        imei: 'DEMO9',
        condition: 'Màn hình nứt, cảm ứng vẫn hoạt động',
        repairRequest: 'Thay màn hình và kiểm tra cảm ứng',
        price: 1600000,
        payment: 'Chuyển khoản',
      },
    })
    const [marketer] = await q('select ' + publicProfile + ' from profiles where id=5')
    await saveRecord(q, marketer, {
      kind: 'marketing_tasks',
      data: {
        at: at.slice(0, 10),
        name: 'Giới thiệu máy mới',
        description: 'Video trải nghiệm',
        platform: 'TikTok',
        format: 'Video',
        status: 'Hoàn thành',
        views: 12000,
        interactions: 500,
        leads: 12,
      },
    })
    for (const uid of [2, 3, 4])
      await adjust(q, uid, {
        day: at.slice(0, 10),
        start: '08:00',
        finish: '',
        mark: marks[0],
        note: 'Dữ liệu mẫu',
      })
  })
} finally {
  await db.close()
}
