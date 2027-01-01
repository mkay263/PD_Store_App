export const departments = ['Bán hàng', 'Kỹ thuật', 'Marketing']
export const modules = {
  sales: 'Bán hàng',
  purchases: 'Thu mua',
  repair_orders: 'Sửa chữa',
  marketing_tasks: 'Quảng cáo',
}
export type Kind = keyof typeof modules
export const kinds = Object.keys(modules) as Kind[]
export const deviceKinds = ['sales', 'purchases', 'repair_orders'] as const
export const paymentMethods = ['Chuyển khoản', 'Tiền mặt']
export const marks = [
  'Đi làm',
  'Đi muộn',
  'Về sớm',
  'Nghỉ có phép',
  'Nghỉ không phép',
  'Nghỉ nửa ngày',
  'Chưa chấm công',
]
export const states = ['Chờ duyệt', 'Đang hoạt động', 'Đã khóa']
export const requestNames = {
  password: 'Cấp lại mật khẩu',
  attendance: 'Điều chỉnh công',
  edit: 'Chỉnh sửa dữ liệu',
}
export function local(d = new Date()) {
  return new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19)
}
export function dateVN(d: string) {
  return d?.slice(0, 10).split('-').reverse().join('/') || '—'
}
export const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫'
export const prefix = { sales: 'BH', purchases: 'TM', repair_orders: 'SC', marketing_tasks: 'MK' }
export function code(kind: Kind, id: number) {
  return prefix[kind] + '-' + String(id).padStart(5, '0')
}
export interface Profile {
  joined?: string
  deleted?: boolean
  id: number
  name: string
  dept: string
  role: string
  state: number
  phone?: string
  username?: string
  avatar?: string
  tech?: boolean
  forced?: boolean
  shift?: number
}
export function personalTrade(kind: string) {
  return kind === 'sales' || kind === 'purchases'
}

export function contactFor(me: Profile, kind: string) {
  if (me.role === 'admin') return
  if (kind === 'repair_orders' && me.dept !== 'Kỹ thuật') return 'Liên hệ kĩ thuật'
  if (kind === 'marketing_tasks' && me.dept !== 'Marketing') return 'Liên hệ Marketing'
}

export type Values = Record<string, string | number>
export interface RecordData {
  id: number
  owner: number
  kind: Kind
  data: Values
  confirmed: boolean
  deleted: boolean
  version: number
}
export interface Attendance {
  id: number
  owner: number
  day: string
  start: string
  finish: string
  mark: string
  shift: string
  note: string
  deleted: boolean
}
export interface Change {
  id: number
  owner: number
  kind: keyof typeof requestNames
  target: string
  data: Values
  state: string
}
export interface Activity {
  author?: string
  id: number
  owner: number
  message: string
  target: string
  at: string
  seen?: boolean
}
export interface Shift {
  id: number
  name: string
  start: string
  finish: string
}
export interface Snapshot {
  me: Profile
  people: Profile[]
  records: RecordData[]
  attendance: Attendance[]
  requests: Change[]
  shifts: Shift[]
  notifications: Activity[]
  logs: Activity[]
}
type Field = {
  label: string
  type?: string[] | string
  required?: boolean
  requiredOnCreate?: boolean
  private?: boolean
}
export type Fields = Record<string, Field>
const machine: Fields = {
  name: { label: 'Tên máy', required: true },
  imei: { label: 'IMEI / Serial', required: true },
  condition: { label: 'Tình trạng máy', requiredOnCreate: true },
}
const payment: Fields = {
  price: { label: 'Số tiền', type: 'money', required: true },
  payment: {
    label: 'Hình thức thanh toán',
    type: paymentMethods,
  },
}
const note = { label: 'Ghi chú', private: true }
export const fields: Record<Kind, Fields> = {
  sales: { ...machine, ...payment },
  purchases: { ...machine, ...payment },
  repair_orders: {
    ...machine,
    repairRequest: { label: 'Nội dung cần sửa', requiredOnCreate: true },
    ...payment,
  },
  marketing_tasks: {
    at: { label: 'Ngày thực hiện', type: 'date', required: true },
    name: { label: 'Tên công việc', required: true },
    description: { label: 'Nội dung', required: true },
    platform: {
      label: 'Nền tảng',
      type: ['Facebook', 'TikTok', 'Instagram', 'Zalo', 'Khác'],
      required: true,
    },
    format: {
      label: 'Loại nội dung',
      type: ['Bài viết', 'Video', 'Hình ảnh', 'Livestream', 'Quảng cáo'],
      required: true,
    },
    link: { label: 'Đường dẫn', type: 'url' },
    views: { label: 'Lượt xem', type: 'number' },
    interactions: { label: 'Tương tác', type: 'number' },
    leads: { label: 'Khách tiềm năng', type: 'number' },
    cost: { label: 'Chi phí quảng cáo', type: 'money' },
    status: { label: 'Trạng thái', type: ['Đang làm', 'Hoàn thành', 'Tạm dừng'], required: true },
    note,
  },
}
export function isDeviceComplete({ kind, data }: RecordData) {
  return Object.keys(fields[kind]).every((key) => {
    const value = data[key]
    if (key === 'payment') return paymentMethods.includes(String(value))
    if (key === 'price') return typeof value === 'number' && Number.isFinite(value) && value >= 0
    return typeof value === 'string' && value.trim().length > 0
  })
}
export function shortName(full: string) {
  return full.trim().split(/\s+/).slice(-2).join(' ')
}
export const noticeSeparator = ' ⦁ '

// Older notices used spaced dashes around the code and before the amount.
export function notificationContent(author: string, message: string, target: string) {
  const actor = shortName(author || 'Nhân viên')
  const text = noticeText(message, target)
  return { actor, text, body: actor + noticeSeparator + text }
}

export function noticeText(message: string, target: string) {
  const [kind, ref] = target.split('/')
  if (!kinds.includes(kind as Kind) || !message.includes(' - ')) return message
  const key = code(kind as Kind, Number(ref))
  return message
    .replace(' - ' + key + ' - ', noticeSeparator + key + noticeSeparator)
    .replace(/ - (?=[0-9.]+ ₫$)/, noticeSeparator)
}

export function recordMessage(action: string, kind: Kind, id: number, data: Values) {
  const parts = [action + ' ' + modules[kind], code(kind, id), data.name]
  if (kind !== 'marketing_tasks' && typeof data.price === 'number') parts.push(money(total(data)))
  return parts.join(noticeSeparator)
}
export function total(d: Values) {
  return Number(d.qty || 1) * Number(d.price || 0)
}
export function days(a: Attendance) {
  if (a.mark === marks[5]) return 0.5
  return a.start || a.mark === marks[0] ? 1 : 0
}
