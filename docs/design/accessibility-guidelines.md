# Accessibility Guidelines — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Semantic HTML & Landmarks
- Sử dụng đúng `<header>`, `<nav>`, `<main>`, `<aside>`, `<section>` với heading phân cấp tuần tự (`h1` duy nhất mỗi trang → `h2` → `h3`).
- Mọi nút chỉ có icon (ví dụ đóng drawer, copy, archive) bắt buộc có `aria-label` rõ nghĩa.
- Bảng dữ liệu dùng `<table>`, `<thead>`, `<th scope="col">`.

## 2. Keyboard Navigation & Focus Management
- Toàn bộ chức năng (tạo prompt, trả lời clarification, chọn model, execute, cancel, approve phase) phải thao tác được 100% bằng bàn phím (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Esc`, Arrow keys cho Tabs/RadioGroup).
- **Focus Visibility**: Luôn giữ `:focus-visible` ring rõ ràng (tối thiểu `2px` offset), không bao giờ dùng `outline: none` mà không thay thế.
- **Modal & Drawer**: Focus trap khi mở `Dialog`/`Sheet`; nhấn `Esc` đóng và trả focus về nút kích hoạt ban đầu.
- **Dynamic Updates**: Dùng `aria-live="polite"` cho thông báo hoàn tất stream SSE, lưu version, hoặc cảnh báo lỗi (`NormalizedAIError`).

## 3. Contrast & Reduced Motion
- **Contrast**: Văn bản thường đạt tối thiểu `4.5:1`, văn bản lớn/icon UI tối thiểu `3:1` trên cả Light và Dark theme. Không dựa vào màu sắc đơn lẻ để truyền đạt trạng thái (`Confirmed`, `Assumed`, `Pending`, `Rejected` luôn có text).
- **Reduced Motion**: Tôn trọng `@media (prefers-reduced-motion: reduce)` — tắt/giảm animation chuyển tab, drawer và pulse skeleton khi người dùng bật cài đặt giảm chuyển động trên hệ điều hành.
