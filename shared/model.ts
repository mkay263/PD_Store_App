export const departments = ['Bán hàng', 'Kỹ thuật', 'Marketing']
export const modules = {
  sales: 'Bán hàng',
  purchases: 'Thu mua',
  repair_orders: 'Sửa chữa',
  marketing_tasks: 'Marketing',
}
export type Kind = keyof typeof modules
export const kinds = Object.keys(modules) as Kind[]
export const statuses = [
  'Đã tiếp nhận',
  'Đang kiểm tra',
  'Đang báo giá',
  'Chờ khách xác nhận',
  'Chờ linh kiện',
  'Đang sửa chữa',
  'Sửa chữa hoàn tất',
  'Đã trả khách',
  'Không sửa được',
  'Khách hủy sửa chữa',
]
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
  private?: boolean
  progress?: boolean
}
export type Fields = Record<string, Field>
const device: Fields = {
  at: { label: 'Thời gian', type: 'datetime-local', required: true },
  name: { label: 'Tên máy', required: true },
  imei: { label: 'IMEI / Serial', required: true },
  condition: { label: 'Tình trạng máy', required: true },
}
const trade: Fields = {
  ...device,
  storage: { label: 'Dung lượng' },
  color: { label: 'Màu sắc' },
  qty: { label: 'Số lượng', type: 'number', required: true },
  estimate: { label: 'Giá dự kiến', type: 'money' },
  price: { label: 'Đơn giá thực tế', type: 'money', required: true },
  customer: { label: 'Thông tin khách hàng', private: true },
  photo: { label: 'Ảnh máy', type: 'file', private: true },
}
const note = { label: 'Ghi chú', private: true }
export const fields: Record<Kind, Fields> = {
  sales: {
    ...trade,
    payment: {
      label: 'Thanh toán',
      type: ['Tiền mặt', 'Chuyển khoản', 'Thẻ', 'Trả góp', 'Kết hợp'],
      required: true,
    },
    note,
  },
  purchases: {
    ...trade,
    condition: { label: 'Ngoại hình', required: true },
    functionality: { label: 'Chức năng', required: true },
    fault: { label: 'Lỗi máy' },
    note,
  },
  repair_orders: {
    ...device,
    customer: { label: 'Tên khách hàng', private: true, required: true },
    phone: { label: 'Điện thoại khách', type: 'tel', private: true, required: true },
    fault: { label: 'Mô tả lỗi', required: true },
    before: { label: 'Ảnh tiếp nhận', type: 'file', private: true },
    tech: { label: 'Kỹ thuật viên', type: 'tech' },
    status: { label: 'Tiến độ', type: statuses, required: true, progress: true },
    diagnosis: { label: 'Kết quả kiểm tra', progress: true },
    solution: { label: 'Phương án sửa', progress: true },
    parts: { label: 'Linh kiện thay thế', progress: true },
    cost: { label: 'Chi phí linh kiện', type: 'money', private: true },
    price: { label: 'Giá báo khách', type: 'money', private: true },
    paid: { label: 'Đã thanh toán', type: 'money', private: true },
    due: { label: 'Dự kiến trả', type: 'date' },
    returned: { label: 'Ngày trả thực tế', type: 'date', progress: true },
    after: { label: 'Ảnh sau sửa', type: 'file', private: true, progress: true },
    warranty: { label: 'Bảo hành', progress: true },
    note,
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
    photo: { label: 'Ảnh minh chứng', type: 'file', private: true },
    status: { label: 'Trạng thái', type: ['Đang làm', 'Hoàn thành', 'Tạm dừng'], required: true },
    note,
  },
}
export function total(d: Values) {
  return Number(d.qty || 1) * Number(d.price || 0)
}
export function hours(a: Attendance) {
  return a.finish && a.start
    ? (Date.parse('2000-01-01T' + a.finish) - Date.parse('2000-01-01T' + a.start)) / 3600000
    : 0
}
export function days(a: Attendance) {
  return a.mark === marks[5] ? 0.5 : a.start ? 1 : 0
}
