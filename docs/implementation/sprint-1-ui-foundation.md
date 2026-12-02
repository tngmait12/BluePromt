# Sprint 1 — Task C: App Shell & Dashboard UI Foundation Report

- **Ngày thực hiện**: 2026-12-02
- **Story liên kết**: `ST-104` (Onboarding/Preferences Foundation & Responsive App Shell)
- **Tham chiếu**: [information-architecture.md](file:///d:/Project/BluePromt/docs/design/information-architecture.md), [design-system.md](file:///d:/Project/BluePromt/docs/design/design-system.md), [responsive-guidelines.md](file:///d:/Project/BluePromt/docs/design/responsive-guidelines.md), [accessibility-guidelines.md](file:///d:/Project/BluePromt/docs/design/accessibility-guidelines.md)

---

## 1. Thành phần đã triển khai

1. **Design Tokens & Primitives**:
   - `src/app/globals.css`: OKLCH neutral & semantic status tokens (`--color-status-confirmed`, `--color-status-assumed`, `--color-status-pending`, `--color-status-error`), `--shadow-subtle`, `--shadow-panel`, `:focus-visible` ring và `@media (prefers-reduced-motion: reduce)`.
   - `src/components/ui/badge.tsx` và `src/components/ui/skeleton.tsx`.
2. **Responsive AppShell (`src/components/workspace/app-shell.tsx`)**:
   - Desktop: Sidebar có thể thu gọn/mở rộng (`PanelLeftClose` / `PanelLeftOpen`).
   - Mobile (`< 768px`): Topbar + Slide-out Navigation Drawer (`role="dialog"`, đóng bằng `Esc`, trả focus về nút mở).
   - Header: Hiển thị workspace context, search placeholder ở trạng thái `disabled` (`Tìm kiếm (Sprint 2)...`), `ModeToggleSwitch` (`Guided` ↔ `Advanced` gọi `PATCH /api/me/preferences`), và User Menu có nút `Đăng xuất` (`POST /api/auth/logout`).
   - Navigation items chưa triển khai (`Prompt Studio`, `Prompt Library`, `Executions`, `Projects`) được đánh dấu `disabled` (`aria-disabled="true"`) kèm badge sprint rõ ràng.
3. **Dashboard (`src/app/dashboard/page.tsx`, `dashboard-view.tsx`, `loading.tsx`, `error.tsx`)**:
   - Bảo vệ route ở server qua `requireAuthenticatedUser()` (redirect `/auth` nếu chưa đăng nhập).
   - Quick actions (`Optimize Prompt`, `New Project`, `Open Library`) được đặt trạng thái `disabled` minh bạch theo Sprint 2/4 (không tạo nút chết hoặc số liệu giả).
   - Hiển thị dữ liệu thật từ DB (nếu kết nối sẵn sàng), Empty state khi 0 bản ghi, Loading skeletons và Error state có nút thử lại.
4. **Testing**:
   - Component tests (`AppShell`, `DashboardView`) bằng Vitest + `@testing-library/react`.
   - Playwright config (`playwright.config.ts`) và smoke tests (`e2e/smoke.spec.ts`).
