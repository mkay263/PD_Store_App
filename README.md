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
| sale, sale2   | Bán hàng và thu mua theo tài khoản, tháng |
| tech          | Kho sửa chữa chung của Kỹ thuật           |
| marketing     | Kho quảng cáo chung của Marketing         |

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
2. Đặt `DATABASE_URL` ở dịch vụ Node. Chỉ dùng cơ sở dữ liệu trống trong bước tạo ban đầu. Cấu hình TLS và chứng thư theo nhà cung cấp. Chạy `npm ci`, `npm run build`, sau đó `npm run migrate` một lần để tạo [lược đồ](server/schema.sql).
3. Đặt các biến ADMIN bằng trình quản lý bí mật của máy chủ rồi chạy `npm run admin`. Lệnh từ chối tạo thêm quản trị viên nếu đã có. Gỡ các biến ADMIN khỏi tiến trình sau khi tạo. Đăng nhập bằng tên hoặc số điện thoại. Đăng ký từ web luôn tạo nhân viên chờ duyệt.
4. Đặt `APP_ORIGIN` và chạy `npm start` từ thư mục dự án. Dùng một tiến trình Node để phục vụ nhóm 10 người. Giữ các gói phụ thuộc và thư mục `dist`, `server`, `shared`. Chỉ công khai cổng HTTPS của proxy. Proxy chuyển tiếp Host, địa chỉ máy khách, cho phép tải 5 MB mỗi yêu cầu và tắt đệm cho `/api/events`. Chọn thời gian chờ luồng trên 20 giây. Ví dụ một lớp proxy duy nhất đặt `TRUST_PROXY_HOPS=1`. Cookie vận hành yêu cầu HTTPS.
5. Mở địa chỉ HTTPS trên hai thiết bị. Đăng ký một nhân viên, duyệt, nhập một giao dịch, kiểm tra thông báo, xác nhận, yêu cầu mở khóa, kiểm tra báo cáo và đăng xuất. Dùng môi trường thử có cơ sở dữ liệu riêng trước khi nhập thông tin khách thật.

Mỗi tài khoản có hai danh sách cá nhân, **Bán hàng** và **Thu mua**. Bộ lọc tháng mặc định là tháng hiện tại theo giờ Việt Nam. Chọn tháng cũ để tra cứu, chỉnh sửa hoặc xuất phiếu theo quyền. Phiếu mới luôn thuộc tháng hiện tại. Admin xem phiếu theo tháng, nhóm theo người tạo trong **Bán hàng** và **Thu mua**. Admin xem báo cáo tại **Tổng quan** và tra cứu lịch đi làm, nghỉ theo ngày tại **Chấm công**.

- Bộ phận **Kỹ thuật** và Admin dùng chung **Sửa chữa**. Tài khoản khác thấy “Liên hệ kĩ thuật”.
- Bộ phận **Marketing** và Admin dùng chung **Quảng cáo**. Tài khoản khác thấy “Liên hệ Marketing”.
- Thành viên cùng bộ phận được thêm phiếu và chỉnh sửa phiếu chưa khóa trong kho chung. Hệ thống lưu người tạo ban đầu và ghi nhật ký người sửa. Chỉ người tạo phiếu máy hoặc Admin được xóa. Admin quản lý thùng rác và khôi phục dữ liệu.
- Admin chọn bộ phận trong **Nhân viên**. Đổi bộ phận sẽ thay đổi quyền truy cập kho chung. API lấy thông tin tài khoản từ phiên đăng nhập và PostgreSQL kiểm tra quyền đọc, ghi trên từng dòng. Khi nâng cấp, [tệp cập nhật](server/teams.sql) áp dụng quy tắc này cho các phiếu hiện có.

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

- Vào **Nhân viên** để duyệt tài khoản, quản lý bộ phận và khóa hoặc mở tài khoản. Nhân viên dùng mật khẩu tạm cần đổi mật khẩu sau khi đăng nhập.
- Trong **Chấm công**, nhấn **Vào làm** một lần trong ngày theo giờ Việt Nam. Dấu ✓ chỉ ngày đi làm, dấu × chỉ ngày nghỉ hoặc ngày đã qua chưa chấm công. Ngày tương lai để trống, trừ ngày đã ghi nhận nghỉ.
- **Bán hàng**, **Thu mua** và **Sửa chữa** đều có tên máy, IMEI / Serial, tình trạng máy, số tiền và hình thức thanh toán. Phiếu sửa chữa có thêm **Nội dung cần sửa** để ghi yêu cầu của khách. Mã phiếu và ngày ghi nhận được tạo tự động. Mỗi tài khoản chỉ được bán một IMEI / Serial một lần trong một tháng. Phiếu đã xóa được bỏ qua khi kiểm tra trùng mã.
- Chọn **Chuyển khoản** hoặc **Tiền mặt**. Nếu chưa biết cách thanh toán, giữ **Chưa chọn** rồi lưu. Dòng vàng nhạt là phiếu thiếu thông tin, dòng xanh nhạt là phiếu đã điền đủ. Mở phiếu và chọn **Chỉnh sửa** để bổ sung hoặc thay đổi hình thức thanh toán. Người tạo có thể chọn **Xóa** ở cả hai trạng thái. Admin có thể khôi phục phiếu từ **Thùng rác**.
- Nhấn mã bản ghi để mở chi tiết. Admin xác nhận để khóa dữ liệu. Nhân viên gửi lý do nếu cần chỉnh sửa. Khi Admin duyệt, bản ghi mở lại để nhân viên sửa rồi Admin xác nhận lần nữa. Việc mở khóa áp dụng cho những người đã có quyền sửa bản ghi đó. Nếu có thay đổi đồng thời, mở lại bản ghi trước khi lưu.
- Thông báo mới hiện khi có thay đổi. Chọn thông báo để đi đến dữ liệu. Admin có thể xem nhật ký gần nhất, kiểm tra yêu cầu, xóa mềm và khôi phục từ **Thùng rác**. Khi khôi phục, xử lý xung đột mã máy hoặc ngày chấm công nếu có.
- Admin vào **Báo cáo** để lọc theo nhân viên, khoảng ngày và xuất Excel. Báo cáo giao dịch máy có cột tình trạng máy. Báo cáo sửa chữa có thêm nội dung cần sửa.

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

`npm test` kiểm tra API và quyền truy cập qua các phiên Admin và nhân viên trên PostgreSQL nhúng. Hai tài khoản có thể bán cùng IMEI trong hai kho riêng. Kiểm thử kiểm tra quyền đọc, ghi, chấm công một lần mỗi ngày, duyệt chỉnh sửa, xóa mềm và khôi phục. `npm run build` kiểm tra TypeScript và tạo bản web tối ưu.

Ảnh [trang đăng nhập](src/store.webp) được tạo bằng ImageGen tích hợp. [Mô tả tạo ảnh](design-prompt.txt).
