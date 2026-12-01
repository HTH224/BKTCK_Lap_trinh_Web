# BKTCK_Lap_trinh_Web

## Website quản lý nhà trọ

Đây là bài tập lớn môn Lập trình Web của nhóm mình. Nhóm làm website để hỗ trợ chủ nhà trọ theo dõi phòng và người thuê.

### Công nghệ

- React và Vite: giao diện.
- Node.js và Express: API.
- MongoDB và Mongoose: lưu tài khoản.

### Phần nhóm đang làm

- Đăng ký và đăng nhập bằng email.
- Mật khẩu được mã hóa trước khi lưu.
- API trả về JWT để xác nhận người dùng đã đăng nhập.
- Xem thông tin tài khoản và đăng xuất.

### Chạy chương trình

Cài Node.js 20 trở lên và bật MongoDB. Trong PowerShell ở thư mục dự án, tạo file cấu hình:

```powershell
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Kiểm tra `MONGODB_URI` và đổi `JWT_SECRET` trong file `.env`. Sau đó mở `http://localhost:5173` trên trình duyệt. Nếu dùng MongoDB Atlas, thay `MONGODB_URI` bằng connection string của nhóm.
