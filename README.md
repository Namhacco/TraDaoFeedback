# TRÀ ĐÀO THUỐC LÁ – Website Đánh Giá & Góp Ý Khách Hàng (QR Code)

Website phản hồi khách hàng tại bàn cho quán **TRÀ ĐÀO THUỐC LÁ**, thiết kế theo **Mẫu B (Retro Minimal)** kết hợp **khung Glassmorphism trên nền đỏ đô**, sử dụng đúng 2 biểu trưng thương hiệu gốc (tem giấy & minh họa ly nước + ghế nhựa), lưu dữ liệu vào **Google Sheets**, gửi thông báo HTML về **Gmail (`tradaothuocla.sg@gmail.com`)** qua **Google Apps Script**, kèm trang quản trị có xác thực máy chủ.

---

## 1. Cấu trúc thư mục

```text
WebAPI/
├── index.html                 # Trang góp ý dành cho khách hàng quét QR (mobile-first)
├── admin.html                 # Trang quản trị riêng (có đăng nhập xác thực từ Apps Script)
├── css/
│   └── styles.css             # Giao diện nền đỏ đô + các khung kính (glass) + responsive
├── js/
│   ├── config.js              # Cấu hình URL Google Apps Script Web App
│   ├── validators.js          # Bộ kiểm tra dữ liệu (họ tên, SĐT VN, góp ý)
│   ├── feedback.js            # Logic form khách hàng, chống spam, chống bấm nhiều lần
│   └── admin.js               # Logic đăng nhập, thống kê, biểu đồ, lọc & xử lý góp ý
├── assets/
│   ├── logo-stamp.svg         # Logo 1: Tem giấy TRÀ ĐÀO THUỐC LÁ
│   └── logo-stool.svg         # Logo 2: Minh họa ly nước và ghế nhựa
├── apps-script/
│   └── Code.gs                # Backend Google Apps Script (Sheets + Gmail + Admin Auth)
├── tests/
│   └── validation.test.js     # Bộ kiểm thử tự động cho frontend & logic Apps Script
└── README.md                  # Hướng dẫn cài đặt, cấu hình, deploy và kiểm thử
```

---

## 2. Hướng dẫn tạo Google Sheets & triển khai Google Apps Script

### Bước 1: Tạo Google Sheets
1. Đăng nhập tài khoản Google quản lý quán (khuyến nghị dùng chính `tradaothuocla.sg@gmail.com`).
2. Tạo một Google Sheet mới, đặt tên ví dụ: **`TRÀ ĐÀO THUỐC LÁ - Phản hồi khách hàng`**.
3. Không chia sẻ công khai (giữ chế độ **Riêng tư / Restricted** để khách hàng không truy cập được).

### Bước 2: Gắn mã Google Apps Script (`apps-script/Code.gs`)
1. Trên thanh menu của Google Sheets, chọn **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Xóa toàn bộ mã mặc định trong `Code.gs`, dán toàn bộ nội dung file `apps-script/Code.gs` vào và nhấn **Lưu (Ctrl + S)**.
3. Chọn hàm **`setupInitialSpreadsheet`** trên thanh công cụ → nhấn **Chạy (Run)** để tự động tạo sheet **`Feedback`** và tiêu đề 9 cột:
   - `ID đánh giá` | `Thời gian gửi` | `Họ tên` | `Số điện thoại` | `Bàn / Nguồn QR` | `Nội dung góp ý chung` | `Yêu cầu liên hệ lại` | `Trạng thái xử lý` | `Trạng thái gửi email`

### Bước 3: Cấp quyền Google Apps Script & Gmail
Khi chạy `setupInitialSpreadsheet` lần đầu, Google sẽ hiện hộp thoại yêu cầu cấp quyền:
1. Nhấn **Xem lại quyền (Review permissions)** → chọn tài khoản Google chủ quán.
2. Nếu thấy màn hình *"Google hasn't verified this app"*, nhấn **Nâng cao (Advanced)** → **Đi tới ... (không an toàn) / Go to ... (unsafe)**.
3. Nhấn **Cho phép (Allow)** để cấp quyền ghi Google Sheets và gửi email qua `MailApp.sendEmail()` tới `tradaothuocla.sg@gmail.com`.

### Bước 4: Thiết lập tài khoản Admin cho trang `admin.html`
1. Trong file `Code.gs` trên Apps Script Editor, tìm hàm **`setupAdminAccount()`**.
2. Đổi `username` và `plainPassword` thành tài khoản & mật khẩu mạnh của chủ quán.
3. Chọn hàm **`setupAdminAccount`** → nhấn **Chạy (Run)** một lần để lưu muối ngẫu nhiên (`ADMIN_SALT`) và mã băm SHA-256 (`ADMIN_PASSWORD_HASH`) vào **Project Settings → Script Properties**.
4. **Quan trọng**: Sau khi chạy xong, hãy xóa mật khẩu thô trong `Code.gs` (trả lại giá trị giữ chỗ) và nhấn **Lưu** để mật khẩu không lưu dạng văn bản thuần trong code.

### Bước 5: Triển khai Web App (Deploy)
1. Nhấn **Triển khai (Deploy) → Triển khai mới (New deployment)**.
2. Chọn loại: **Ứng dụng web (Web app)**.
3. Cấu hình bắt buộc:
   - **Thực thi dưới danh nghĩa (Execute as)**: `Tôi` (`Me` - tài khoản chủ quán)
   - **Ai có quyền truy cập (Who has access)**: `Bất kỳ ai` (`Anyone`) *(bắt buộc để khách quét QR gửi bài không cần đăng nhập Google; trang `admin.html` vẫn được bảo vệ bằng token xác thực riêng)*
4. Nhấn **Triển khai (Deploy)** → sao chép **URL ứng dụng web** có dạng:
   `https://script.google.com/macros/s/AKfycb.../exec`
5. Mở file `js/config.js` trong dự án, thay giá trị `APPS_SCRIPT_URL` bằng URL vừa sao chép.

---

## 3. Hướng dẫn cấu hình nhận thông báo Gmail

- Email nhận mặc định trong `apps-script/Code.gs` là **`tradaothuocla.sg@gmail.com`** (`CONFIG.OWNER_EMAIL`).
- Nếu cần thêm người quản lý nhận cùng lúc, có thể sửa `to: 'tradaothuocla.sg@gmail.com,quanly@...'`.
- Khi khách gửi phản hồi:
  1. Dữ liệu được ghi vào Google Sheets **trước**.
  2. Sau khi ghi thành công mới gọi `MailApp.sendEmail()` gửi email HTML theo tông đỏ & kem.
  3. Tiêu đề email: `[ĐÁNH GIÁ MỚI] - TRÀ ĐÀO THUỐC LÁ` (thêm `[CẦN CHÚ Ý]` nếu khách yêu cầu liên hệ lại).
  4. Nếu gửi Gmail bị lỗi (ví dụ hết hạn mức ngày), dữ liệu trên Google Sheets **vẫn được giữ nguyên**, cột `Trạng thái gửi email` sẽ ghi rõ `Lỗi gửi email: ...` để chủ quán kiểm tra.

---

## 4. Hướng dẫn Deploy Website miễn phí

Website là 100% tĩnh (HTML/CSS/JS), không cần server riêng hay hosting trả phí. Bạn có thể deploy miễn phí bằng một trong các cách sau:

### Cách 1: Cloudflare Pages / Vercel / Netlify (Khuyên dùng – nhanh nhất)
1. Đẩy thư mục `WebAPI/` lên GitHub (hoặc kéo-thả trực tiếp thư mục vào Netlify Drop / Cloudflare Pages).
2. Không cần lệnh build (`Build command`: để trống, `Output directory`: `.`).
3. Nhận tên miền HTTPS miễn phí (ví dụ `https://tradaothuocla-feedback.pages.dev`).

### Cách 2: GitHub Pages
1. Tạo repository GitHub mới và push toàn bộ file trong `WebAPI/` lên nhánh `main`.
2. Vào **Settings → Pages → Source: Deploy from a branch (`main` / `/root`) → Save**.
3. Sau 1–2 phút, truy cập URL GitHub Pages để kiểm tra.

- Trang cho khách hàng: `https://<ten-mien-cua-ban>/` (`index.html`)
- Trang quản trị riêng: `https://<ten-mien-cua-ban>/admin.html` (không gắn link trên trang khách hàng)

---

## 5. Hướng dẫn tạo QR Code đặt tại bàn quán

1. Lấy URL website đã deploy ở Bước 4.
2. Nếu muốn biết phản hồi từ bàn nào, thêm tham số `?table=01`, `?table=02`, ... vào cuối link:
   - Bàn 1: `https://<ten-mien-cua-ban>/?table=01`
   - Bàn 2: `https://<ten-mien-cua-ban>/?table=02`
3. Dùng công cụ tạo mã QR (ví dụ QRCode Monkey hoặc Canva) dán từng link để tải ảnh PNG/SVG độ phân giải cao.
4. In lên thẻ mica hoặc sticker đặt tại từng bàn của quán **TRÀ ĐÀO THUỐC LÁ**.

---

## 6. Kiểm thử (QA Checklist & Automated Tests)

### Chạy kiểm thử tự động
```bash
node tests/validation.test.js
```

### Danh sách kịch bản kiểm thử thực tế trên trình duyệt & điện thoại
| STT | Kịch bản | Kết quả kỳ vọng |
|---|---|---|
| 1 | Gửi góp ý đầy đủ (tên, SĐT, ý kiến chung, yêu cầu liên hệ = Có) | Hiện màn hình `CẢM ƠN BẠN!`, thêm 1 dòng vào Sheet `Feedback`, Gmail nhận email có nhãn `[CẦN CHÚ Ý]` và `CẦN LIÊN HỆ KHÁCH HÀNG` |
| 2 | Bỏ trống họ và tên | Chặn gửi, báo lỗi ngay dưới ô Họ tên |
| 3 | Nhập sai SĐT Việt Nam (thiếu số, sai đầu số, chứa chữ) | Chặn gửi, báo lỗi định dạng SĐT VN |
| 4 | Bỏ trống hoặc nhập dưới 5 ký tự ở ô Ý kiến đóng góp | Chặn gửi, báo lỗi yêu cầu nhập nội dung |
| 5 | Chọn liên hệ lại = `Có` / mặc định `Không` | Mặc định là `Không`; khi chọn `Có` email hiện nhãn `CẦN LIÊN HỆ KHÁCH HÀNG` |
| 8 | Bấm nút `GỬI GÓP Ý` nhiều lần liên tiếp | Nút khóa ngay khi đang gửi, kèm `requestId` chống trùng ở backend |
| 9 | Mất mạng / sai URL Apps Script | Hiện banner lỗi rõ ràng, giữ nguyên nội dung khách đã nhập để gửi lại |
| 10 | Gmail gửi thất bại (mô phỏng lỗi `MailApp`) | Dữ liệu trong Google Sheets không bị xóa, cột email ghi rõ trạng thái lỗi |
| 11 | Truy cập `admin.html` | Phải đăng nhập đúng tài khoản cấu hình trong `Script Properties` mới xem được dữ liệu & đánh dấu đã xử lý |
| 12 | Mở bằng iPhone/Android qua QR Code | Không tràn ngang, nút bấm lớn dễ chạm, hiệu ứng khung kính trên nền đỏ đô hiển thị rõ ràng |
