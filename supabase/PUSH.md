# Nhắc lịch CO qua Web Push

Áp dụng cho bản Next.js chạy trên HTTPS. Bản `index.html` chạy độc lập chỉ có nhắc lịch trong trang.

## Cấu hình cho quản trị viên

1. Chạy `supabase/push.sql` trong SQL Editor của dự án Supabase đã có `schema.sql`.
2. Tạo cặp khóa một lần trên máy quản trị bằng `npx web-push generate-vapid-keys`. Tạo chuỗi bí mật riêng cho lịch gửi bằng `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Lưu các giá trị trong trình quản lý bí mật. Không gửi khóa qua tin nhắn hay commit vào Git.
3. Trong Vercel, thêm các biến sau vào môi trường Production của ứng dụng Next.js rồi triển khai lại. Giữ nguyên `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

| Biến | Giá trị |
| --- | --- |
| `NEXT_PUBLIC_VAPID_KEY` | Public Key của cặp VAPID |
| `VAPID_PRIVATE_KEY` | Private Key tương ứng, chỉ dùng trên máy chủ |
| `VAPID_SUBJECT` | `mailto:` kèm địa chỉ hỗ trợ thực tế |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa máy chủ của đúng dự án Supabase |
| `CRON_SECRET` | Chuỗi bí mật dành riêng cho lịch gửi |

4. Trong Supabase Vault, tạo `smed_push_url` với URL HTTPS chính thức kết thúc bằng `/api/push/dispatch` và `smed_push_secret` với đúng giá trị `CRON_SECRET`. Chạy `supabase/push-cron.sql` trong SQL Editor. Kiểm tra lịch sử chạy `smed-push` và mã HTTP của `/api/push/dispatch` trên Vercel. Nếu cần dừng, chạy `select cron.unschedule('smed-push');`. Không ghi khóa trực tiếp trong định nghĩa tác vụ.
5. Không bật lịch gửi cho nhiều bản triển khai chung một cơ sở dữ liệu. Giữ cặp VAPID ổn định. Khi thay khóa, người dùng cần đăng ký lại thiết bị.

## Bật trên điện thoại

- **iPhone/iPad, iOS/iPadOS 16.4 trở lên:** vào Safari, chọn Chia sẻ → Thêm vào Màn hình chính. Mở SMED từ biểu tượng đó.
- **Android:** mở SMED bằng Chrome có hỗ trợ thông báo. Cho phép Chrome hiển thị thông báo trong cài đặt hệ thống.
- Mặc định, mỗi tài khoản nhận nhắc lịch CO liên quan. Khi đăng nhập bằng PIN, chọn **Cho phép** nếu trình duyệt hỏi. Máy chủ xác minh PIN qua HTTPS để liên kết thiết bị.
- Trong **Cài đặt → Tài khoản của tôi**, bỏ chọn **Nhắc lịch CO của tôi** để tắt trên mọi thiết bị. Để bật lại, chọn ô này và nhấn **Nhận thông báo khi đóng web** nếu máy chưa đăng ký. Người đang đăng nhập cũng có thể đăng ký tại đây.
- Khi dùng chung máy, hãy đăng xuất trước khi giao máy. Mã CO và chuyền có thể hiện trên màn hình khóa.

## Kiểm tra trước khi đưa vào sử dụng

Dùng CO thử được phép trên môi trường thử nghiệm. Phân công cho tài khoản thử, đặt giờ dừng sau 10 phút, đóng tab và khóa màn hình. Với ngưỡng mặc định 30 phút, máy chủ sẽ xét gửi ở lượt chạy tiếp theo, mỗi phút tối đa 100 lượt thiết bị/CO. Chạm thông báo để mở đúng CO. Kiểm tra lại với máy mất mạng trước khi tạo CO và kết nối lại trước giờ dừng.

Nhà cung cấp push có thể giữ thông báo đến giờ dừng. Khi nhận, thiết bị cần kết nối được với máy chủ để kiểm tra lại lịch và phân công. CO đã hủy, đã bắt đầu, đổi giờ hoặc hết hạn sẽ không hiện lời nhắc cũ. Chế độ tập trung, tiết kiệm pin, trình duyệt bị buộc dừng hoặc mất mạng có thể gây trễ hay bỏ lỡ thông báo. Không dùng Web Push làm kênh duy nhất cho cảnh báo an toàn.
