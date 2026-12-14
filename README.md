# Hanzi · Học tiếng Trung

Ứng dụng React Native và Expo bằng tiếng Việt, chạy trên iOS, Android và web.

## Chạy app

Cài Node.js 22 LTS, rồi chạy trong thư mục dự án.

```bash
npm ci
npm run web
```

Mở http://localhost:8081. Để chạy trên điện thoại, dùng `npm start` rồi quét mã QR bằng ứng dụng Expo Go tương thích với Expo SDK 56. `npm run ios` và `npm run android` mở app trên máy mô phỏng đã được cài đặt.

```bash
npm run typecheck
npm run build:web
```

Bản web tĩnh được xuất vào thư mục `dist/`.

## Nội dung và chức năng

- HSK 1 có 10 bài nhập môn tiếng Trung phổ thông. HSK 2–6 có một bài mẫu mỗi cấp. Mỗi bài gồm từ vựng, ví dụ, ngữ pháp, hội thoại song ngữ, trắc nghiệm nghĩa, điền chữ Hán, sắp xếp câu và nghe hiểu.
- Pinyin có thanh mẫu, vận mẫu, 4 thanh và thanh nhẹ. Luyện nghe có ba tốc độ và chế độ shadowing thu âm để tự nghe lại.
- Luyện viết gồm 8 chữ Hán, hoạt hình thứ tự nét, ô viết tay và gợi ý khi nét lệch mẫu.
- Flashcard lên lịch ôn dựa trên câu trả lời. Tiến độ, từ đã lưu và lịch sử học được lưu trên thiết bị. Dữ liệu của web và điện thoại được lưu riêng.
- Ba tình huống hội thoại mẫu hoạt động khi chưa cấu hình gia sư AI.
- Bài thanh điệu có bản thu của người bản xứ. Các phần đọc câu và từ vựng dùng giọng Quan thoại tổng hợp của thiết bị hoặc trình duyệt. Cài giọng tiếng Trung giản thể trong phần trợ năng hoặc giọng nói nếu thiết bị thiếu giọng phù hợp. Quyền micro được yêu cầu khi bạn bắt đầu thu âm. Trình duyệt cần chạy ở localhost hoặc trên HTTPS để bật micro.

## Bật gia sư AI tùy chọn

1. Chép `.env.example` thành `.env` và đặt khóa API vào `OPENAI_API_KEY`. Khóa chỉ dùng trong server. Tài khoản OpenAI API cần có quyền sử dụng các model đã cấu hình.
2. Chạy `npm run tutor` ở một terminal riêng.
3. Khởi động lại Expo. Trong **Luyện hội thoại**, chọn **Gia sư AI**.

Trên điện thoại, cấu hình `EXPO_PUBLIC_TUTOR_URL` bằng địa chỉ server mà điện thoại truy cập được. Nếu thử server trên mạng LAN tin cậy, đặt `TUTOR_HOST=0.0.0.0` và dùng địa chỉ IP của máy chạy server. Với web, `TUTOR_WEB_ORIGIN` phải khớp chính xác địa chỉ đang mở trong trình duyệt. Server đi kèm dành cho môi trường phát triển cá nhân.

Gia sư phản hồi bằng tiếng Trung, dịch sang tiếng Việt, góp ý ngữ pháp và cách dùng từ, gợi ý bài tập dựa trên lượt nói gần nhất và đưa từ mới vào bộ thẻ khi người học lưu. Bản thu được chuyển thành văn bản khi người học nhấn **Gửi bản thu**. Gợi ý phát âm dựa trên từ được nhận dạng và pinyin mẫu. Việc chấm thanh điệu trên tín hiệu giọng nói cần một bộ đánh giá phát âm chuyên dụng.

## Nguồn dữ liệu

Dữ liệu thứ tự nét đến từ [Hanzi Writer Data](https://github.com/chanind/hanzi-writer-data) và [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), phân phối theo [Arphic Public License](public/ARPHICPL.txt). Minh họa gấu trúc được tạo cho dự án.

Các bản thu thanh điệu lấy từ The Shtooka Project qua Wikimedia Commons. [Tác giả, tệp gốc và giấy phép](public/audio-credits.txt).
