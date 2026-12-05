# Bài tập lớn Lập trình Web — Quản lý nhà trọ

Website giúp chủ trọ quản lý phòng, người thuê, hợp đồng và hóa đơn điện nước. Người thuê có tài khoản riêng để xem phòng trống, theo dõi hợp đồng và xem hóa đơn của mình.

## Công nghệ nhóm dùng

- React, Vite và React Router cho các màn hình.
- Zustand để chia sẻ danh sách hóa đơn giữa các thành phần giao diện.
- Node.js, Express cho API theo kiểu REST.
- MongoDB Atlas, Mongoose để lưu tài khoản, phòng, hồ sơ người thuê, hợp đồng và hóa đơn.
- JWT để xác thực; mật khẩu được mã hóa bằng bcrypt.

## Chức năng chính

- Đăng ký và đăng nhập bằng email.
- Phân quyền chủ trọ và người thuê. Chỉ email chủ trọ được cấu hình mới quản lý dữ liệu.
- Chủ trọ thêm, xem, sửa, xóa phòng; theo dõi người thuê và thỏa thuận hợp đồng.
- Chủ trọ lập hóa đơn theo kỳ, nhập chỉ số điện nước, ghi khoản đã thu và xuất danh sách CSV.
- Chủ trọ nhận thông báo trong ứng dụng khi tiền trọ hoặc hóa đơn đến hạn/quá hạn, khi có đề nghị thuê mới hoặc yêu cầu gia hạn; có thể đánh dấu đã đọc.
- Người thuê xem phòng trống, gửi đề nghị hợp đồng, xem hồ sơ và chỉ đọc hóa đơn được gắn với tài khoản của mình.
- Người thuê có thể gửi yêu cầu gia hạn từ hợp đồng đã ký; chủ trọ xem xét điều khoản và người thuê xác nhận phiên bản cuối.
- Màn hình tự co giãn cho máy tính và điện thoại.

## Cấu trúc thư mục

```text
apps/
  api/
    src/models/       # Các cấu trúc dữ liệu MongoDB
    src/routes/       # API đăng nhập, phòng, người thuê, hợp đồng, hóa đơn, thông báo
    src/middleware/   # Kiểm tra đăng nhập và quyền chủ trọ
  web/
    src/              # Các trang React và CSS
vercel.json           # Cấu hình build giao diện và điều hướng trang
```

## Chạy trên máy cá nhân

Cần cài Node.js 20 trở lên. Mở PowerShell tại thư mục có `package.json`:

```powershell
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Điền thông tin MongoDB Atlas và email chủ trọ vào `.env`, sau đó mở `http://localhost:5173`. File `.env` chỉ lưu trên máy, đã được Git bỏ qua và không đưa lên GitHub. Nếu mật khẩu MongoDB có ký tự đặc biệt, cần mã hóa theo URL trước khi điền vào `MONGODB_URI`.

## Triển khai lên Internet

### 1. Đưa phiên bản mới lên GitHub

Commit và push nhánh `main` sau khi kiểm tra không có `.env` trong danh sách file. GitHub lưu mã nguồn; website chạy thật sẽ nằm trên dịch vụ triển khai.

### 2. Chạy API trên Render

Tạo một **Web Service** và kết nối repository. Giữ thư mục gốc repository làm Root Directory để Render nhận được npm workspaces. Dùng các lệnh:

```text
Build Command: npm ci
Start Command: npm run start --workspace api
```

Thêm các biến trong trang Environment của Render:

```text
MONGODB_URI       = chuỗi kết nối MongoDB Atlas
JWT_SECRET        = chuỗi bí mật dài, riêng cho production
JWT_EXPIRES_IN    = 1d
OWNER_EMAIL       = email duy nhất được cấp quyền chủ trọ
CLIENT_ORIGIN     = địa chỉ website Vercel sau khi giao diện được deploy
```

Sau khi deploy, lưu địa chỉ API Render, ví dụ `https://ten-dich-vu.onrender.com`. Kiểm tra địa chỉ `/api/health`; phản hồi cần có `status: ok` và `databaseReady: true`.

### 3. Cho Render kết nối Atlas

Trong Render, mở thông tin dịch vụ và sao chép các dải IP outbound của dịch vụ. Thêm các dải này vào **Network Access / IP Access List** của MongoDB Atlas. Chỉ mở IP cần thiết; tránh cho phép mọi địa chỉ Internet nếu không cần.

### 4. Chạy giao diện trên Vercel

Import cùng repository vào Vercel và để Root Directory là gốc repository. File `vercel.json` đã đặt lệnh build, thư mục đầu ra và chuyển các đường dẫn như `/owner/bills` về ứng dụng React.

Thêm biến build ở Vercel:

```text
VITE_API_URL = https://ten-dich-vu.onrender.com
```

Deploy giao diện để lấy URL Vercel, sau đó quay lại Render và đặt `CLIENT_ORIGIN` bằng chính URL đó (không thêm dấu `/` cuối). Lưu biến này để Render triển khai lại API. Nếu sửa `VITE_API_URL`, hãy build/deploy lại giao diện.

### 5. Kiểm tra sau khi deploy

- Mở URL Vercel và tải lại trang ở `/login`, `/owner/overview` hoặc `/tenant/rooms`.
- Đăng nhập bằng tài khoản chủ trọ và kiểm tra thêm phòng, người thuê, hóa đơn.
- Đăng nhập bằng tài khoản người thuê để xác nhận chỉ xem được dữ liệu của tài khoản đó.
- Kiểm tra API `/api/health`; nếu `databaseReady` là `false`, xem lại `MONGODB_URI` và IP Access List của Atlas.

Không lưu mật khẩu, JWT secret hoặc URI cơ sở dữ liệu trong mã nguồn hay biến `VITE_*`; biến có tiền tố `VITE_` được đóng gói vào trình duyệt.
