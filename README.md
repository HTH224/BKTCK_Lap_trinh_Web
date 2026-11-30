# Quản lý nhà trọ — repo nộp bài

Đây là repo làm bài theo từng ngày. Bản đầy đủ trong thư mục tham khảo khác, không đưa nguyên khối vào repo này. Mỗi commit cần khớp với phần mà nhóm đã tự làm, chạy và có thể giải thích khi bảo vệ.

## Mục tiêu hôm nay

Khởi tạo một ứng dụng React/Vite và một API Express. Trang kiểm tra kết nối tới GET /api/health. Cơ sở dữ liệu, đăng nhập và chức năng quản lý sẽ được bổ sung theo từng chặng.

## Chạy trên máy

Yêu cầu Node.js 20 trở lên.

1. Mở PowerShell tại thư mục gốc của repo.
2. Cài thư viện bằng npm install.
3. Khởi động web và API bằng npm run dev.
4. Mở http://localhost:5173. Huy hiệu kết nối báo “API đã sẵn sàng” khi hai phần nói chuyện được.

Dừng bằng Ctrl+C tại cửa sổ đang chạy.

## Kế hoạch commit đến hạn 07/12/2026

| Ngày | Phần việc cần hoàn thành | Kiến thức chính |
| --- | --- | --- |
| 30/11 | Khởi tạo Git, chạy React/Vite và API health | Terminal, npm, Git, frontend/backend |
| 01/12 | Đăng ký/đăng nhập; Context, JWT và bcrypt | Component, form, middleware, token |
| 02/12 | Quản lý phòng CRUD end-to-end | REST, Express route, Mongoose |
| 03/12 | Quản lý người thuê CRUD end-to-end | Schema, validation, form |
| 04/12 | Hợp đồng và quan hệ phòng/người thuê | ObjectId, populate, quy tắc thuê trùng |
| 05/12 | Hóa đơn điện nước, thanh toán và tổng quan | Tính toán, Zustand, status code |
| 06/12 | Responsive, tài liệu, slide và hoàn thiện demo | Trình bày kiến trúc, giải thích code |
| 07/12 | Chạy lại, nộp và bảo vệ | Demo và hỏi đáp |

## Quy tắc commit

- Tạo một commit sau khi hoàn thành một phần có thể giải thích được.
- Dùng nội dung mô tả thay đổi, ví dụ “Khởi tạo giao diện Vite” hoặc “Thêm API kiểm tra trạng thái”.
- Không commit .env, mật khẩu hoặc node_modules.
- Không tạo commit lùi ngày. Ghi nhận phần việc thật của từng thành viên.

## Cấu hình GitHub

Tạo một repository rỗng trên GitHub. Trước commit đầu, thiết lập tên và email của chính bạn trong terminal:

    git config user.name "Tên của bạn"
    git config user.email "email GitHub của bạn"

Sau đó thêm các file và tạo commit đầu:

    git add .
    git commit -m "Khoi tao giao dien va API"

Kết nối repository và đẩy commit đầu:

    git remote add origin https://github.com/TEN_NHOM/quan-ly-nha-tro.git
    git push -u origin main

Từ những ngày sau, sau mỗi phần việc hoàn tất:

    git add .
    git commit -m "Mo ta phan vua lam"
    git push

## Lưu ý nhóm

Đề bài ghi nhóm 3–4 sinh viên. Nếu nhóm hiện có 2 người, hãy xin giảng viên chấp thuận hoặc bổ sung thành viên trước khi chốt phân công.
