# Đưa PD Store lên mạng cho nhân viên dùng trên điện thoại

**Kết quả** là một địa chỉ HTTPS dùng chung cho cửa hàng. Render chạy web, API và thông báo. Supabase lưu dữ liệu trong PostgreSQL. Mỗi người đăng nhập bằng tài khoản PD Store của mình. Máy tính ở cửa hàng có thể tắt sau khi triển khai.

## 1. Tạo cơ sở dữ liệu

1. Vào [Supabase Dashboard](https://supabase.com/dashboard), chọn **New project**. Tạo dự án riêng cho cửa hàng, ví dụ `pd-store`. Ưu tiên Singapore nếu có. Lưu mật khẩu cơ sở dữ liệu trong trình quản lý mật khẩu.
2. Chờ dự án sẵn sàng. Bấm **Connect** và chọn **Session pooler** với cổng **5432**. Sao chép chuỗi URI của dự án. [Hướng dẫn kết nối của Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Thay toàn bộ phần `[YOUR-PASSWORD]` bằng mật khẩu cơ sở dữ liệu vừa lưu, bỏ cả hai dấu ngoặc. Giữ đúng tên người dùng có mã dự án và tên máy chủ mà Supabase cấp. Nếu mật khẩu chứa ký tự đặc biệt, mã hóa thành phần mật khẩu theo chuẩn URL ngay trên máy của bạn, ví dụ `@` thành `%40` và `#` thành `%23`.
4. Thêm `?sslmode=verify-full` vào cuối nếu chuỗi chưa có tham số. Nếu có tham số khác, dùng `&sslmode=verify-full`. Chỉ giữ một tham số sslmode. Dưới đây là ví dụ minh họa cấu trúc.

```text
postgresql://postgres.MA_DU_AN:MAT_KHAU_DA_MA_HOA@TEN_MAY_CHU_POOLER:5432/postgres?sslmode=verify-full
```

Máy chủ dùng [CA công khai của Supabase](server/supabase-ca.crt) cho tên miền `*.pooler.supabase.com` và kiểm tra tên máy chủ bằng `verify-full`. Chứng thư lấy từ **Database → Settings → SSL configuration → Download certificate**. Khi nhà cung cấp đổi CA, đối chiếu chứng thư trên Dashboard và cập nhật tệp trong bản triển khai. Nếu cấu hình `sslrootcert` riêng, ứng dụng ưu tiên tệp được chỉ định.

Giữ chuỗi này riêng để nhập vào Render. Ứng dụng kết nối PostgreSQL trực tiếp từ máy chủ bằng thư viện pg. Bạn có thể tắt Data API nếu dự án chỉ phục vụ PD Store. Giữ schema `pd` ngoài danh sách Exposed schemas. Tài khoản quản trị của cửa hàng được tạo ở bước 2, tách biệt với Supabase Authentication. [Quản lý quyền truy cập dữ liệu trên Supabase](https://supabase.com/docs/guides/database/secure-data)

## 2. Tạo dịch vụ web

[Mở cấu hình PD Store trên Render](https://render.com/deploy?repo=https://github.com/mkay263/PD_Store_App)

Nếu Render yêu cầu chọn kho, mở [Render Dashboard](https://dashboard.render.com/), chọn **New → Blueprint**, kết nối GitHub và cấp quyền cho riêng kho [PD Store](https://github.com/mkay263/PD_Store_App). Chọn nhánh `main`, tệp [render.yaml](render.yaml) ở thư mục gốc, đặt tên Blueprint tùy ý. [Tài liệu Render](https://render.com/docs/infrastructure-as-code)

Điền bốn biến trong màn hình thiết lập. Nhập giá trị trực tiếp, bỏ dấu ngoặc kép và khoảng trắng ở hai đầu.

| Biến             | Giá trị                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | Chuỗi Session pooler đã chuẩn bị ở bước 1. Giữ biến này trên Render.                                          |
| `ADMIN_USER`     | Tên đăng nhập Admin đầu tiên, ví dụ `quanly`. Bắt đầu bằng chữ cái Latin, dài 3–40 ký tự.                     |
| `ADMIN_PHONE`    | Số điện thoại của quản trị viên, 10 chữ số bắt đầu bằng 0.                                                    |
| `ADMIN_PASSWORD` | Mật khẩu đăng nhập PD Store do bạn đặt, từ 8 đến 128 ký tự. Chọn mật khẩu riêng, khác mật khẩu cơ sở dữ liệu. |

Bấm **Deploy Blueprint** và chờ dịch vụ báo **Live**. Bản cấu hình dùng một dịch vụ web Node tại Singapore. Khi khởi động lần đầu trên dự án mới, máy chủ tự tạo schema `pd`, vai trò `pd_member`, các bảng, chính sách và một Admin trong cùng giao dịch. Các lần khởi động sau giữ nguyên dữ liệu và mật khẩu. Tài khoản mẫu chỉ tồn tại trong bản thử cục bộ.

Chọn dịch vụ, sao chép URL HTTPS mà Render hiển thị. Mở `/healthz` trên cùng địa chỉ, ví dụ `https://TEN-DICH-VU.onrender.com/healthz`. Kết quả mong đợi là **OK**. Quay lại trang chính và đăng nhập bằng `ADMIN_USER` và `ADMIN_PASSWORD`.

Sau lần đăng nhập thành công, vào **Environment** của dịch vụ, xóa ba biến bắt đầu bằng `ADMIN_`. Giữ lại `DATABASE_URL`, `TRUST_PROXY_HOPS` và `NODE_VERSION`. Lưu thay đổi và triển khai lại. Sau khi dịch vụ trở lại trạng thái Live, đăng nhập lại bằng tài khoản vừa tạo. Để đổi mật khẩu, vào **Tài khoản**.

**Khôi phục Admin.** Khi còn đăng nhập, vào **Tài khoản → Khôi phục mật khẩu Admin**, xác nhận mật khẩu hiện tại và tạo mã. Cất mã riêng trong trình quản lý mật khẩu. Tạo lại mã sẽ vô hiệu mã trước đó. Khi quên mật khẩu, chọn **Quên mật khẩu? → Admin có mã khôi phục**, nhập tài khoản, mã và mật khẩu mới. Dùng mã thành công sẽ đăng xuất mọi phiên của Admin đó. Đăng nhập lại và tạo mã dự phòng mới.

**Thông tin cá nhân.** Admin và nhân viên vào **Tài khoản** để sửa họ tên, điện thoại và ảnh đại diện của mình. Xác nhận bằng mật khẩu hiện tại. Quyền, bộ phận và ca làm do Admin quản lý.

## 3. Cài PD Store trên iPhone

1. Dùng Safari mở đúng tên miền HTTPS chính thức. Chọn **Chia sẻ → Thêm vào Màn hình chính**. Nếu có tùy chọn **Mở dưới dạng ứng dụng web**, hãy bật rồi chọn **Thêm**.
2. Mở **PD Store** từ biểu tượng màu xanh trên màn hình chính. Đăng nhập trong cửa sổ này. Trên máy cá nhân, chọn **Ghi nhớ đăng nhập** để giữ phiên tối đa 30 ngày. Bỏ chọn nếu dùng chung máy. Phiên mặc định kéo dài 12 giờ. Khi bàn giao điện thoại, đăng xuất để ngắt phiên và đăng ký nhận thông báo của tài khoản trên máy.
3. Với iOS 16.4 trở lên, trong ứng dụng vừa cài, nhấn biểu tượng chuông → **Bật thông báo trên máy này** → **Cho phép**. Nhấn **Gửi thử**, chuyển sang màn hình chính, kiểm tra thông báo và chạm vào để về hộp thư. Mỗi người chủ động cho phép trên từng thiết bị. Khi đã cấp quyền, Admin nhận sự kiện từ nhân viên, nhân viên nhận phản hồi và cập nhật được giao. Mọi thông báo có thể hiển thị tên người gửi và nội dung như trong hộp thư trên màn hình khóa, bao gồm cả yêu cầu mật khẩu và giá máy. Nút **Gửi thử** dùng phiếu minh họa có nhãn [Thử].
4. Tạo phiếu bằng dữ liệu chữ và số. Mở lại phiếu để kiểm tra thông tin đã lưu. Với phiếu từng có ảnh, tài khoản có quyền vẫn xem được ảnh cũ trong phần chi tiết.
5. Nếu gặp cảnh báo mất mạng, giữ nguyên biểu mẫu, kết nối lại rồi kiểm tra danh sách trước khi gửi lại. Nếu mất mạng sau khi bấm lưu, giao dịch có thể đã đến máy chủ. Ứng dụng chỉ báo thành công khi đã nhận phản hồi API. Service Worker hiển thị trang nhắc kết nối lại khi mở ứng dụng lúc ngoại tuyến.

Máy chủ tự tạo cặp khóa VAPID ở lần khởi động đầu. Khóa nằm trong schema riêng của Supabase. Giữ nguyên cơ sở dữ liệu khi cập nhật phiên bản. Render cung cấp `RENDER_EXTERNAL_URL` cho tên miền mặc định. Nếu đổi tên miền, đặt `APP_ORIGIN` bằng địa chỉ HTTPS mới rồi cài lại ứng dụng và bật thông báo trên tên miền đó.

### Cập nhật ứng dụng trên điện thoại

Giữ nguyên biểu tượng PD Store nếu vẫn dùng cùng địa chỉ HTTPS. Sau lần triển khai đầu tiên có tính năng tự cập nhật, hãy lưu xong phiếu, đóng hẳn cửa sổ PD Store trong màn hình đa nhiệm rồi mở lại từ biểu tượng cũ để nhận tính năng này.

Từ lần sau, khi Render báo **Live**, PD Store kiểm tra giao diện mới khi bạn quay lại ứng dụng, khi có mạng trở lại và mỗi 5 phút khi đang mở. Nếu đang mở hộp thoại, nhập biểu mẫu hoặc lưu dữ liệu, hãy hoàn tất thao tác rồi chuyển ra màn hình chính và mở lại PD Store để kiểm tra ngay.

## 4. Đưa nhân viên vào sử dụng

1. Gửi cho nhân viên **đường dẫn HTTPS của Render**. Mỗi người mở bằng Safari hoặc Chrome, chọn **Đăng ký**, điền thông tin và gửi.
2. Admin vào **Nhân viên**, mở từng người đang chờ duyệt. Đối chiếu họ tên, điện thoại, chọn bộ phận, ca và trạng thái **Đang hoạt động**, rồi lưu. Với kỹ thuật viên cần cập nhật tiến độ, bật quyền cập nhật phiếu được giao.
3. Nhân viên đăng nhập bằng tên hoặc số điện thoại đã đăng ký. Kiểm tra **Vào làm** trên điện thoại nhân viên và mở **Chấm công** trên điện thoại quản lý để đối chiếu. Kiểm tra một giao dịch, phê duyệt và báo cáo trước khi vận hành.
4. Có thể đặt biểu tượng trên màn hình chính. Trên **iPhone**, dùng Safari → Chia sẻ → Thêm vào MH chính. Trên **Android**, dùng Chrome → ⋮ → Thêm vào màn hình chính → Tạo lối tắt. Nếu đang mở trong Zalo, chọn mở bằng trình duyệt ngoài. [Hướng dẫn iPhone](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios) · [Hướng dẫn Android](https://support.google.com/chrome/answer/15085120?hl=vi&co=GENIE.Platform%3DAndroid)

Ứng dụng cần Internet để ghi dữ liệu. Thông báo đồng bộ khi ứng dụng đang mở. Khi mở lại trang, ứng dụng lấy dữ liệu mới. Bản mẫu trên máy và dữ liệu trong Supabase độc lập.

## 5. Khi có lỗi

| Dấu hiệu                                     | Cách xử lý                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lỗi kết nối, sai tên máy chủ hoặc timeout    | Chọn lại **Session pooler**, cổng 5432. Kiểm tra dự án Supabase đang hoạt động và tên máy chủ khớp chuỗi Connect.                                                                                                                                                                                                                                                                          |
| `password authentication failed`             | Kiểm tra mật khẩu cơ sở dữ liệu, phần tên người dùng `postgres.MA_DU_AN` và cách mã hóa ký tự trong URI. Cập nhật `DATABASE_URL` ở Render và triển khai lại.                                                                                                                                                                                                                               |
| Lỗi chuỗi chứng thư TLS                      | Tải chứng thư CA từ phần SSL của Supabase. Tải lên **Environment → Secret Files** của Render với tên `supabase.crt` rồi đặt `NODE_EXTRA_CA_CERTS=/etc/secrets/supabase.crt`. Giữ chế độ `verify-full` và triển khai lại. [TLS của Supabase](https://supabase.com/docs/guides/platform/ssl-enforcement) · [Tệp bí mật trên Render](https://render.com/docs/configure-environment-variables) |
| Lỗi tạo role, tạo schema hoặc chuyển vai trò | Kiểm tra người dùng kết nối có quyền tạo schema, tạo và nhận vai trò `pd_member`. Với dự án Supabase mới, dùng URI Session pooler có tên người dùng bắt đầu bằng `postgres.`.                                                                                                                                                                                                              |
| Gửi biểu mẫu bị lỗi 403                      | Mở đúng URL HTTPS trên Render. Nếu dùng tên miền riêng, đặt `APP_ORIGIN` thành địa chỉ chính xác, ví dụ `https://store.example.com`, bỏ dấu gạch chéo cuối.                                                                                                                                                                                                                                |
| Tài khoản chờ duyệt hoặc bị khóa             | Admin mở **Nhân viên** để kiểm tra trạng thái. Khi quên mật khẩu, nhân viên gửi yêu cầu, Admin cấp lại và nhân viên đổi mật khẩu khi đăng nhập.                                                                                                                                                                                                                                            |

## 6. Sử dụng hằng ngày

- [Bản cấu hình](render.yaml) chọn gói Free để thử. Render có thể cho dịch vụ ngủ sau 15 phút không có lưu lượng vào. Lần tiếp theo trang cần thời gian khởi động. Supabase có thể tạm dừng dự án Free có ít hoạt động trong 7 ngày. Khi dùng để chấm công hằng ngày, chọn dịch vụ luôn hoạt động và kiểm tra lịch sao lưu của gói Supabase. [Render Free](https://render.com/docs/free) · [Supabase khi vận hành](https://supabase.com/docs/guides/platform/going-into-prod)
- Đặt lịch [sao lưu và thử phục hồi](README.md#sao-lưu-và-khôi-phục). Theo dõi dung lượng PostgreSQL trên Supabase.
- Cấu hình tắt tự triển khai sau mỗi lần đẩy mã. Khi có bản cập nhật, kiểm tra thay đổi và sao lưu trước khi chọn **Manual Deploy → Deploy latest commit**. Giữ nguyên DATABASE_URL để tiếp tục dùng dữ liệu hiện có.
