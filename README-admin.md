# LanVy Shop — Admin Dashboard

Bản triển khai này **không sử dụng Supabase**. Hệ thống sử dụng GitHub làm nơi lưu cấu hình công khai/ẩn, Vercel Functions để xác thực và ghi dữ liệu, cùng Vercel Routing Middleware để chặn truy cập trực tiếp vào các nhánh đã tắt.

## 1. Kiến trúc

- Trang chủ `/`: khu vực đăng nhập và dashboard Admin, không công khai.
- `/login.html`: màn hình đăng nhập.
- `/api/admin`: API xác thực, đọc và cập nhật danh sách trang.
- `data/products.json`: cấu hình sản phẩm; không chứa bí mật.
- `proxy.js`: kiểm tra phiên Admin ở trang chủ và trạng thái ON/OFF ở từng nhánh sản phẩm.
- Vercel Environment Variables: lưu Gmail Admin, hash mật khẩu, khóa ký phiên và GitHub token.

Hai trang sản phẩm hiện có được giữ nguyên. Trạng thái khởi tạo trong JSON vẫn là ON cho cả hai trang.

## 2. Cấu hình GitHub Token

Tạo Fine-grained Personal Access Token trong GitHub:
1. Chỉ chọn repository `tanvyphat/LanVyShop`.
2. Repository permissions: `Contents: Read and write`.
3. Không cần đưa token vào repository hoặc file HTML.

## 3. Tạo hash mật khẩu

Trên máy có Node.js, chạy:

```bash
npm run hash:password
```

Nhập mật khẩu Admin (tối thiểu 12 ký tự). Công cụ in ra giá trị `ADMIN_PASSWORD_HASH=...`. Chỉ copy phần giá trị sau dấu `=` để cấu hình trên Vercel. Mật khẩu gốc không được lưu trong repository.

Tạo khóa ký phiên riêng:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## 4. Thêm Environment Variables trên Vercel

Trong Vercel Project → Settings → Environment Variables, thêm các biến sau cho Production. Không cần cấp các biến này cho Preview; nếu bật đăng nhập Preview thì API vẫn khóa thao tác ghi để tránh sửa dữ liệu Production:

| Key | Value |
|---|---|
| `ADMIN_EMAIL` | Gmail Admin đầy đủ |
| `ADMIN_PASSWORD_HASH` | Hash được tạo ở bước 3 |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên từ lệnh ở bước 3 |
| `GITHUB_TOKEN` | Fine-grained token ở bước 2 |

Sau khi thêm hoặc thay đổi Environment Variables, redeploy project một lần.

## 5. Cách sử dụng

- Mở domain → tự chuyển tới trang đăng nhập.
- Đăng nhập bằng Gmail và mật khẩu đã cấu hình.
- Tại dashboard, gạt ON để công khai nhánh; gạt OFF để trả về 404 kể cả khi khách nhập trực tiếp URL.
- Nút “Thêm trang” thêm một bản ghi quản lý với trạng thái OFF mặc định. Điền đường dẫn dạng `/ten-trang`; file trang tương ứng phải được tạo trong repository trước khi bật ON.
- “Chỉnh sửa” cập nhật tên, mô tả, ảnh đại diện và URL quản lý.
- Mỗi lần lưu sẽ tạo một commit cập nhật `data/products.json` trên nhánh `main`. Vercel được cấu hình bỏ qua build nếu commit chỉ thay đổi file dữ liệu này.

## 6. Lưu ý triển khai

- Cookie phiên là `HttpOnly`, `Secure`, `SameSite=Strict`, hết hạn sau 8 giờ.
- API kiểm tra phiên ở phía server; không có mật khẩu hay GitHub token trong frontend.
- Có giới hạn thử đăng nhập cơ bản theo IP trong mỗi instance serverless.
- Middleware cache cấu hình tối đa 2,5 giây để giảm số lần gọi GitHub API; thay đổi ON/OFF thường được áp dụng sau khoảng thời gian này.
- Trong lần deploy đầu tiên, nếu chưa cấu hình `GITHUB_TOKEN`, middleware tạm thời cho phép các nhánh sản phẩm tiếp tục hoạt động để tránh làm gián đoạn khách hàng. Sau khi cấu hình token, cơ chế chặn ON/OFF được kích hoạt. Nếu token đã cấu hình nhưng không đọc được GitHub, middleware sẽ trả 503 thay vì tự ý công khai trang.
- Token GitHub chỉ có quyền ghi nội dung repository này. Không cấp quyền quản trị repository nếu không cần.

## 7. Kiểm tra trước khi đưa lên Production

1. Thêm đủ bốn Environment Variables.
2. Redeploy.
3. Kiểm tra `/` chuyển về `/login.html` khi chưa đăng nhập.
4. Đăng nhập đúng Gmail/mật khẩu, dashboard phải tải được danh sách từ GitHub.
5. Tắt một nhánh và thử mở trực tiếp URL đó trong cửa sổ ẩn danh; kết quả phải là 404.
6. Bật lại nhánh và xác nhận URL truy cập được.
