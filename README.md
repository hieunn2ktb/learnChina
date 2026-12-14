# Hanzi · Học tiếng Trung

Ứng dụng React Native và Expo bằng tiếng Việt, chạy trên iOS, Android và web.

## Chạy app

Cài Node.js 22 LTS (từ 22.13), rồi chạy trong thư mục dự án.

```bash
npm ci
npm run web
```

Để dùng bản web, mở địa chỉ HTTP mà Expo in trong terminal, thường là http://localhost:8081.

Để thử app trên điện thoại, cài **Expo Go cho SDK 58** và kết nối điện thoại, máy tính vào cùng mạng Wi-Fi. Dừng phiên Expo cũ bằng `Ctrl+C`, rồi chạy:

```bash
npm start -- --go --lan --clear
```

Quét mã QR mới bằng Expo Go trên Android hoặc Camera trên iOS. Nếu Expo yêu cầu đăng nhập, dùng cùng tài khoản trong Expo Go và trong terminal (qua `npx expo login`). `npm run ios` và `npm run android` mở app trên máy mô phỏng đã được cài đặt.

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

## Bật gia sư AI với Google AI Studio (4 kỹ năng: Nghe · Nói · Đọc · Viết)

Ứng dụng sử dụng **Google AI Studio (Gemini API)** cho cả 4 kỹ năng:

- **Luyện nói & Hội thoại:** Nhập vai hội thoại bằng văn bản hoặc thu âm giọng nói trực tiếp để Gemini chấm điểm phát âm, thanh điệu, sửa ngữ pháp và gợi ý từ mới.
- **Luyện nghe:** Tạo bài nghe hội thoại theo HSK 1–6, trắc nghiệm nghe hiểu, nghe chép chính tả AI chấm điểm và chấm phát âm Shadowing.
- **Luyện đọc hiểu:** Tạo bài đọc theo trình độ HSK & chủ đề, bật/tắt Pinyin & dịch Việt, chạm câu để AI phân tích ngữ pháp, đọc thành tiếng chấm phát âm và câu hỏi đọc hiểu.
- **Luyện viết:** Tập viết theo nét, ra đề đặt câu / viết đoạn văn / dịch Việt → Trung để AI chấm sửa chi tiết, và chiết tự chữ Hán + mẹo nhớ.

### Cách 1: Nhập trực tiếp API Key trong app (nhanh nhất cho học cá nhân)

1. Lấy API Key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
2. Mở app, vào mục **Google AI Studio** trên thanh điều hướng.
3. Dán API Key, chọn model (mặc định `gemini-2.5-flash` hoặc bấm **Tải model khả dụng từ tài khoản**), rồi bấm **Kiểm tra kết nối AI**.

Trên điện thoại, mở tab **Nói AI** rồi bấm **Kết nối Gemini**. Nhập khóa ngay trong app vì cấu hình lưu trên web và trong Expo Go là hai bản riêng. Sau khi kiểm tra kết nối thành công, bấm **Mở Luyện Nói AI Gemini** rồi cấp quyền micro khi được hỏi.

### Cách 2: Chạy server proxy cục bộ (giữ API Key ở tệp `.env`)

1. Chép `.env.example` thành `.env` và điền khóa API vào `GEMINI_API_KEY`.
2. Chạy `npm run tutor` ở một terminal riêng (mặc định tại `http://localhost:8787`).
3. Với điện thoại, đặt `TUTOR_HOST=0.0.0.0` trước khi chạy server. Trong **Google AI Studio** của app, điền URL theo IP Wi-Fi của máy tính, ví dụ `http://192.168.1.10:8787`. Kết nối hai thiết bị vào cùng mạng.

## Nguồn dữ liệu

Dữ liệu thứ tự nét đến từ [Hanzi Writer Data](https://github.com/chanind/hanzi-writer-data) và [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), phân phối theo [Arphic Public License](public/ARPHICPL.txt). Minh họa gấu trúc được tạo cho dự án.

Các bản thu thanh điệu lấy từ The Shtooka Project qua Wikimedia Commons. [Tác giả, tệp gốc và giấy phép](public/audio-credits.txt).
