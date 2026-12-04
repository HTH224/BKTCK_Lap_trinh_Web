# BKTCK_Lap_trinh_Web

## Website quản lý nhà trọ

Đây là bài tập lớn môn Lập trình Web của nhóm mình. Nhóm làm website để hỗ trợ chủ nhà trọ theo dõi phòng và người thuê.

### Công nghệ

- React và Vite: giao diện.
- Node.js và Express: API.
- MongoDB và Mongoose: lưu dữ liệu.

### Phần đã làm

- Đăng ký, đăng nhập; mật khẩu được mã hóa và tài khoản được xác thực bằng JWT.
- Thêm, xem, sửa, xóa phòng trọ.
- Tìm phòng theo mã hoặc ghi chú; lọc phòng theo tình trạng.
- Mỗi tài khoản chỉ xem và sửa phòng do mình quản lý.

### Chạy chương trình

Cài Node.js 20 trở lên. Trong PowerShell ở thư mục dự án, tạo file cấu hình riêng trên máy:

```powershell
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Mở `.env` và thay `DB_USERNAME` cùng `URL_ENCODED_DB_PASSWORD` trong `MONGODB_URI` bằng tài khoản Database User của MongoDB Atlas. URI mẫu đã chọn cơ sở dữ liệu `quan-ly-nha-tro`; nếu tên đăng nhập hoặc mật khẩu có ký tự đặc biệt như `@`, `:`, `/` hoặc `#`, hãy mã hóa chúng theo URL. Trong Atlas, thêm địa chỉ IP hiện tại tại mục Network Access.

Đổi `JWT_SECRET` thành chuỗi ngẫu nhiên riêng và đặt `OWNER_EMAIL` thành email chủ trọ. File `.env` chứa thông tin đăng nhập, đã được Git bỏ qua và không đưa lên GitHub. Khi API khởi động thành công, cửa sổ chạy dự án sẽ hiện `Đã kết nối MongoDB`. Mở `http://localhost:5173` trên trình duyệt để sử dụng.
