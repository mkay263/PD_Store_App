# PD Store

**[Triển khai trên Supabase và Render, đăng nhập từ điện thoại](ONLINE.md)** · [Cấu hình Render](render.yaml)

Ứng dụng quản lý nội bộ cửa hàng điện thoại bằng tiếng Việt. Một máy chủ Node phục vụ giao diện React, API và thông báo theo thời gian thực. Trình duyệt trên điện thoại, máy tính bảng và máy tính dùng chung một địa chỉ. Múi giờ nghiệp vụ là Asia/Ho_Chi_Minh (GMT+7), tiền tệ là đồng Việt Nam.

## Dùng trên iPhone

[Mở hướng dẫn cài từ Safari và cấp quyền thông báo](ONLINE.md#3-cài-pd-store-trên-iphone). Web Push yêu cầu HTTPS và ứng dụng đã được thêm vào Màn hình chính trên iOS 16.4 trở lên. [Tài liệu WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Để chạy kiểm thử giả lập iPhone, chạy `npx playwright install webkit`, đặt `PD_WEBKIT=1` và chạy `npm run test:ui`. Kiểm thử API dùng bộ gửi giả lập để kiểm tra phân phối cho Admin, nhân viên và thu hồi theo phiên. Để kiểm tra chuỗi gửi thật, dùng **Gửi thử** trên iPhone đã cài ứng dụng.

## Chạy thử

Dùng Node.js 22.16 trở lên và npm. Mở terminal tại thư mục dự án. Trên PowerShell, có thể dùng `npm.cmd` thay cho `npm`.

```sh
npm ci
npm run build
npm run sample
npm run demo
```

Mở [PD Store](http://127.0.0.1:3000). Dùng mật khẩu mẫu `DemoStore2026!` với một trong các tài khoản dưới đây.

| Tên đăng nhập | Phạm vi kiểm tra                          |
| ------------- | ----------------------------------------- |
| admin         | Quản trị, phê duyệt, báo cáo, ca làm việc |
| sale, sale2   | Bán hàng, thu mua, tiếp nhận máy          |
| tech          | Cập nhật tiến độ phiếu được giao          |
| marketing     | Nội dung, chỉ số và chi phí tiếp thị      |

Chế độ mẫu chỉ lắng nghe trên máy đang chạy. Dữ liệu thử nằm ở `.local/demo`, tách khỏi cả `.local/store` và `DATABASE_URL`. Chỉ chạy lệnh tạo mẫu một lần. Những lần sau dùng `npm run demo`. Các thao tác thử được lưu qua các lần khởi động.

## Cấu hình

Máy chủ đọc biến môi trường hoặc tệp `.env` ở gốc dự án. Có thể sao chép `.env.example` rồi điền các giá trị phù hợp. Giữ tệp này trên máy chủ. Các biến tạo quản trị viên chỉ cần trong lúc khởi tạo.

| Biến             | Mục đích                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| DATABASE_URL     | Chuỗi kết nối riêng đến PostgreSQL. Bắt buộc khi chạy `npm start`.                                                            |
| APP_ORIGIN       | Địa chỉ HTTPS chính xác của cửa hàng, gồm cổng nếu cần và bỏ dấu gạch chéo cuối.                                              |
| PORT             | Cổng HTTP nội bộ, mặc định 3000.                                                                                              |
| TRUST_PROXY_HOPS | Số lớp proxy tin cậy giữa người dùng và Node. Chỉ đặt khi có proxy kiểm soát đường vào.                                       |
| ADMIN_USER       | Tên đăng nhập từ 3 đến 40 ký tự. Ký tự đầu là chữ cái Latin, tiếp theo dùng chữ, số hoặc các dấu chấm, gạch dưới, gạch ngang. |
| ADMIN_NAME       | Tên hiển thị, mặc định là Quản trị viên.                                                                                      |
| ADMIN_PHONE      | Mười chữ số, bắt đầu bằng 0.                                                                                                  |
| ADMIN_PASSWORD   | Mật khẩu riêng, từ 8 đến 128 ký tự.                                                                                           |

Để phát triển trên một máy, để trống `DATABASE_URL`. `npm run admin` khởi tạo PostgreSQL nhúng trong `.local/store` rồi tạo quản trị viên đầu tiên. Tắt máy chủ trước khi chạy công cụ quản trị trên cùng thư mục dữ liệu nhúng. Sau đó chạy `npm run dev`. Ứng dụng ở địa chỉ cục bộ như trên. Nếu đã mở bản mẫu, dừng nó hoặc đặt cổng khác.

## Triển khai cho cửa hàng

Với Supabase và Render, dùng [hướng dẫn thiết lập tự động](ONLINE.md). Các bước dưới đây dành cho máy chủ tự quản lý, khi bạn muốn tạo lược đồ và Admin bằng dòng lệnh.

1. Tạo một cơ sở dữ liệu PostgreSQL riêng trên máy chủ trực tuyến. Thử nghiệm đã dùng PostgreSQL 18. Lược đồ cần quyền tạo schema và vai trò NOLOGIN `pd_member`. Dùng tài khoản quản lý lược đồ, với quyền chuyển sang vai trò này. Giới hạn kết nối cơ sở dữ liệu ở máy chủ ứng dụng. Nếu dùng Supabase, sử dụng kết nối PostgreSQL trực tiếp và giữ schema `pd` riêng tư.
2. Đặt `DATABASE_URL` ở dịch vụ Node. Chỉ dùng cơ sở dữ liệu trống trong bước tạo ban đầu. Cấu hình TLS và chứng thư theo nhà cung cấp. Chạy `npm ci`, `npm run build`, sau đó `npm run migrate` một lần để tạo [lược đồ](server/schema.sql). Nếu đã có schema, lệnh khởi tạo sẽ trả lỗi và giao dịch sẽ được hủy.
3. Đặt các biến ADMIN bằng trình quản lý bí mật của máy chủ rồi chạy `npm run admin`. Lệnh từ chối tạo thêm quản trị viên nếu đã có. Gỡ các biến ADMIN khỏi tiến trình sau khi tạo. Đăng nhập bằng tên hoặc số điện thoại. Đăng ký từ web luôn tạo nhân viên chờ duyệt.
4. Đặt `APP_ORIGIN` và chạy `npm start` từ thư mục dự án. Dùng một tiến trình Node để phục vụ nhóm 10 người. Giữ các gói phụ thuộc và thư mục `dist`, `server`, `shared`. Chỉ công khai cổng HTTPS của proxy. Proxy chuyển tiếp Host, địa chỉ máy khách, cho phép tải 5 MB mỗi yêu cầu và tắt đệm cho `/api/events`. Chọn thời gian chờ luồng trên 20 giây. Ví dụ một lớp proxy duy nhất đặt `TRUST_PROXY_HOPS=1`. Cookie vận hành yêu cầu HTTPS.
5. Mở địa chỉ HTTPS trên hai thiết bị. Đăng ký một nhân viên, duyệt, nhập một giao dịch, kiểm tra thông báo, xác nhận, yêu cầu mở khóa, kiểm tra báo cáo và đăng xuất. Dùng môi trường thử có cơ sở dữ liệu riêng trước khi nhập thông tin khách thật.

Ứng dụng dùng Node/Express cho đăng nhập và API, PostgreSQL cho dữ liệu, SSE cho thông báo. Vai trò PostgreSQL của máy chủ có quyền quản trị lược đồ. API chuyển sang `pd_member` trong giao dịch đọc của nhân viên và khi ghi công việc. RLS, giới hạn cột cùng trigger kiểm tra chủ sở hữu, trạng thái khóa và trường cập nhật tiến độ. API xử lý riêng các thao tác cần đặc quyền như tạo tài khoản, chấm công theo giờ máy chủ và ghi nhật ký. Nhân viên khác chỉ nhận các trường công việc chung. Tên khách, số điện thoại, ghi chú riêng, ảnh cũ và tài chính sửa chữa nằm trong bảng riêng. Phiếu mới chỉ lưu thông tin dạng chữ và số. Ảnh đã lưu trên phiếu cũ vẫn xem được theo phân quyền khi mở chi tiết phiếu.

### Đóng gói bằng Docker

Tại thư mục dự án, tạo image bằng `docker build -t pd-store .`. Ví dụ sau dùng tệp biến môi trường riêng trên máy chủ. Bỏ dấu cách sau dấu `=` và bỏ dấu ngoặc kép bao ngoài giá trị khi dùng `--env-file`. Tạo cơ sở dữ liệu riêng và thiết lập `DATABASE_URL` trước khi chạy.

```sh
docker run --rm --env-file .env pd-store npm run migrate
docker run --rm --env-file .env pd-store npm run admin
```

Hai lệnh trên dành cho lần tạo cơ sở dữ liệu đầu tiên. Sau khi gỡ biến ADMIN khỏi tệp cấu hình, chạy ứng dụng phía sau proxy HTTPS. Ví dụ này dùng cổng 3000.

```sh
docker run -d --name pd-store --restart unless-stopped --env-file .env -p 127.0.0.1:3000:3000 pd-store
```

## Vận hành

- Vào **Cài đặt** để tạo hoặc sửa ca trong ngày. Vào **Nhân viên** để duyệt đăng ký, gán ca và bộ phận, cấp quyền cập nhật cho kỹ thuật viên, khóa hoặc mở tài khoản. Nhân viên mới cần được duyệt ở trạng thái đang hoạt động. Với tài khoản Admin tạo trực tiếp hoặc cấp lại, gửi mật khẩu tạm riêng cho đúng người. Ứng dụng yêu cầu đổi mật khẩu trước khi làm việc.
- Mỗi người có một bản ghi chấm công trong ngày. Vào làm và tan làm dùng đồng hồ máy chủ. Chọn ngày trong lịch tháng để xem hoặc yêu cầu điều chỉnh. Nhân viên nhập thời gian đề nghị và lý do. Admin kiểm tra ở **Phê duyệt** rồi duyệt hoặc từ chối. Với ngày nghỉ trọn ngày, bỏ trống cả hai giờ. Ngày công tính theo ngày có giờ vào, nghỉ nửa ngày tính 0,5. Giờ làm tính từ giờ vào đến giờ ra. Ca mặc định là 08:00–17:00.
- Mỗi lần bán cần IMEI hoặc Serial. Hệ thống chặn mã máy đã bán đang còn hiệu lực. Dùng mã lô riêng nếu ghi nhiều máy trong một dòng. Khi cần theo dõi từng máy, nhập mỗi máy một giao dịch. Thời gian giao dịch mặc định theo giờ Việt Nam. Dùng **Tạo mới** trong từng danh sách để thêm công việc.
- Khi tiếp nhận sửa chữa, chọn kỹ thuật viên đã được cấp quyền. Người đó được cập nhật tiến độ và nội dung kỹ thuật. Các trường tiếp nhận do người tạo hoặc Admin quản lý. Trạng thái trả khách cần ngày trả thực tế.
- Nhấn mã bản ghi để mở chi tiết. Admin xác nhận để khóa dữ liệu. Nhân viên gửi lý do nếu cần chỉnh sửa. Khi Admin duyệt, bản ghi mở lại để nhân viên sửa rồi Admin xác nhận lần nữa. Việc mở khóa áp dụng cho những người đã có quyền sửa bản ghi đó. Nếu có thay đổi đồng thời, mở lại bản ghi trước khi lưu.
- Thông báo mới hiện khi có thay đổi. Chọn thông báo để đi đến dữ liệu. Admin có thể xem nhật ký gần nhất, kiểm tra yêu cầu, xóa mềm và khôi phục từ **Thùng rác**. Khi khôi phục, xử lý xung đột mã máy hoặc ngày chấm công nếu có.
- Trong **Báo cáo**, chọn loại báo cáo và bộ lọc rồi **Xuất Excel**. Tệp XLSX chứa tất cả các dòng phù hợp bộ lọc. Báo cáo hiệu suất tính theo nhân viên ghi nhận. Báo cáo sửa chữa có thêm cột kỹ thuật viên. Khi lọc theo tháng, chọn từ ngày đầu tháng đến ngày cuối tháng. Bảng lịch chấm công xuất theo tháng đã chọn.

## Sao lưu và khôi phục

Với PostgreSQL trực tuyến, đặt lịch sao lưu mỗi đêm và trước khi nâng cấp. Sao lưu toàn bộ cơ sở dữ liệu riêng của ứng dụng, bao gồm ảnh, tài khoản và nhật ký. Hạn chế truy cập và mã hóa nơi lưu bản sao. Ví dụ PowerShell với công cụ PostgreSQL và hai chuỗi kết nối riêng đã đặt trong môi trường.

```powershell
$backupFile = "pd-store-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
pg_dump --format=custom --file=$backupFile --dbname=$env:DATABASE_URL
pg_restore --list $backupFile
```

Khôi phục vào cơ sở dữ liệu trống bằng tài khoản có thể sở hữu các đối tượng. Vai trò `pd_member` là vai trò cấp cụm, cần tạo nếu chưa có và cấp cho tài khoản thực thi ứng dụng. Dùng cùng tên chủ sở hữu khi có thể. Kiểm tra kết quả từng lệnh.

```powershell
pg_restore --exit-on-error --no-owner --dbname=$env:RESTORE_DATABASE_URL $backupFile
psql $env:RESTORE_DATABASE_URL -c "DELETE FROM pd.sessions"
```

Dừng ghi vào hệ thống trước khi chuyển đổi. Đối chiếu số nhân viên, công, doanh thu, ảnh và phân quyền trên bản phục hồi. Chỉ chuyển `DATABASE_URL` sau khi xác minh. Lưu lại cơ sở cũ để có thể quay lại. Với bản nhúng cục bộ, dừng hẳn Node rồi sao chép nguyên thư mục `.local/store` để sao lưu và thử khôi phục trên một thư mục riêng.

## Kiểm thử

Để chạy thử trên trình duyệt, cài Chromium bằng `npx playwright install chromium` hoặc đặt `PD_BROWSER` thành đường dẫn tới tệp chạy Chrome đã có sẵn. Chạy `npm run test:ui`. Bộ kiểm thử mở hai phiên độc lập để đăng ký, duyệt tài khoản, chấm công và nhập giao dịch bán, sau đó kiểm tra đồng bộ và tải báo cáo Excel.

`npm test` khởi tạo PostgreSQL nhúng trong bộ nhớ và gọi API bằng các phiên quản trị, nhân viên bán hàng và kỹ thuật viên. Kiểm thử bao gồm đăng ký, khóa phiên, mật khẩu tạm, quyền truy cập thông tin riêng, chống trùng giao dịch và chấm công, phê duyệt, điều chỉnh công, giới hạn kỹ thuật viên, xóa mềm và khôi phục. `npm run build` kiểm tra TypeScript và tạo bản web tối ưu.

Ảnh [trang đăng nhập](src/store.webp) được tạo bằng ImageGen tích hợp. [Mô tả tạo ảnh](design-prompt.txt).
