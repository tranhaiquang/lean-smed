# SMED Changeover

Ứng dụng quản lý chuyển đổi model chuyền may. Next.js phục vụ giao diện Preact trong `index.html` qua `app/classic/route.ts`. `next.config.mjs` chuyển các đường dẫn giao diện về trang này. Muốn sửa màn hình người dùng đang thấy, bắt đầu từ `index.html`.

## Chạy và kiểm tra

Dùng Node.js 24, cài gói bằng `npm ci`. Tạo `.env.local` theo `.env.example`. Kiểm tra URL dự án trong `index.html`, `supabase/client/supabase-config.js` và `.env.local` trước khi chạy. Giao diện Preact đọc cấu hình nhúng trong HTML nên đổi riêng `.env.local` không đổi được nơi giao diện ghi dữ liệu.

Chạy `npm run dev -- -H 127.0.0.1 -p 3100` rồi mở http://127.0.0.1:3100/. Thao tác ghi có thể thay đổi dữ liệu thật.

- `npm test`: kiểm thử tự động, không ghi vào Supabase.
- `npm run typecheck`: kiểm tra TypeScript.
- `npm run build`: tạo bản triển khai và kiểm tra dữ liệu seed trong HTML.
- `npm start -- -H 127.0.0.1 -p 3100`: chạy bản đã build.

## Cấu trúc

| Vị trí | Nội dung |
| --- | --- |
| `index.html` | Giao diện chính, luồng CO, bản dịch và kết nối Supabase nhúng sẵn |
| `app/` | Route giao diện, API Web Push và manifest |
| `lib/` | Kết nối Supabase và kiểm tra thiết bị nhận push trên máy chủ |
| `public/` | Service Worker, mã đăng ký push và biểu tượng PWA |
| `supabase/` | Schema, thiết lập, nhập model và [hướng dẫn Web Push](supabase/PUSH.md) |
| `supabase/client/` | Cấu hình dùng cho script và adapter kiểm thử |
| `tools/` | Công cụ nhập, đồng bộ tài khoản và loại dữ liệu seed |
| `tests/` | Kiểm thử adapter, push và thứ tự hoạt động |
| `docs/` | [Hướng dẫn sử dụng](docs/HUONG_DAN_SU_DUNG.pdf) và tài liệu Supabase của bản cũ |
| `.local/exports/` | Dữ liệu xuất riêng trên máy. Git và Vercel bỏ qua thư mục này. |

Không phục vụ thư mục gốc bằng máy chủ tệp tĩnh vì có thể làm lộ `.env` và bản lưu. Các công cụ trong `tools/` và `supabase/` có thể ghi dữ liệu thật. Kiểm tra dự án đích trước khi chạy.
