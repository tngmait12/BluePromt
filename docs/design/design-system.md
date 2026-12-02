# Design System — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Nền tảng**: Tailwind CSS v4 (CSS-first `@theme` trong `app/globals.css`) + `shadcn/ui` (New York variant, OKLCH color tokens).
- **Lưu ý thương hiệu**: Chưa tự tạo logo hoặc asset minh họa thương hiệu khi chưa có brand brief cụ thể; sử dụng wordmark văn bản tối giản `PromptForge` và icon hệ thống chuẩn (Lucide).

---

## 1. Bảng màu & Semantic Tokens (OKLCH)

- **Nền & Bề mặt (Light / Dark mode)**: Tối giản, độ tương phản cao theo bảng neutral của `shadcn/ui` (nền chính sạch, card/pane phân tách bằng border mảnh `1px` thay vì shadow nặng).
- **Semantic Status Colors**:
  - `Confirmed / Succeeded`: Emerald (`--status-confirmed`)
  - `Assumed / Warning / Stale`: Amber (`--status-assumed`)
  - `Pending / Neutral`: Slate (`--status-pending`)
  - `Rejected / Failed / Error`: Rose/Red (`--status-error`)
  - *Quy tắc*: Mọi trạng thái màu đều đi kèm text label hoặc icon để đảm bảo accessibility.

---

## 2. Typography & Spacing

- **UI Font**: Sans-serif hệ thống / Inter (`--font-sans`), cỡ chữ cơ bản `14px`–`16px` cho workspace mật độ thông tin cao, line-height `1.5`.
- **Code / Prompt / Diff Font**: Monospace (`--font-mono`, ví dụ JetBrains Mono / Geist Mono) cho Prompt Editor, biến `{{variable}}`, JSON export và Markdown raw.
- **Spacing Scale**: Bội số `4px` (`4`, `8`, `12`, `16`, `24`, `32`), padding pane chuẩn `16px`–`24px`, khoảng cách giữa các pane `12px`–`16px`.
- **Border Radius**: `6px`–`8px` cho cards/inputs/buttons (cảm giác công cụ kỹ thuật chuyên nghiệp, gọn gàng).
