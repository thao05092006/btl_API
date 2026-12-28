# Khách sạn An Nhiên

Mở thư mục dự án trong VS Code. Chọn một trong hai cấu hình F5.

- Trang HTML mô phỏng dùng tệp đang chọn trong html/, ví dụ html/index.html. Dữ liệu mẫu không ghi vào SQLite.
- Máy chủ đăng nhập dùng server.cjs và SQLite. Xem [API.md](API.md) để tạo tài khoản trước khi đăng nhập. Có thể chạy npm start rồi mở http://127.0.0.1:3000/login.

CSS ở css/, JavaScript ở js/, ảnh kiểm thử ở screenshots/. Dùng npm test để chạy các bài kiểm thử và npm run qa để kiểm tra giao diện bằng Chrome.

## Khung ASP.NET Core 8

Mở backend/AnNhien.sln trong Visual Studio, chọn API làm Startup Project rồi nhấn F5, hoặc chạy dotnet run --project backend/API từ thư mục gốc.

- API nhận HTTP, BLL xử lý nghiệp vụ, DAL đọc danh mục mẫu, Model định nghĩa Room và RoomDto.
- Thử http://127.0.0.1:5187/api/rooms, /api/rooms?floor=1, /api/rooms/R1 và /health.
- API này chỉ đọc dữ liệu mẫu trong API/Data/rooms.json. Không đồng bộ với SQLite và không thay thế backend Node.js đang xử lý nghiệp vụ.
