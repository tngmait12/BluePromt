# Definition of Ready (DoR) & Definition of Done (DoD) — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Definition of Ready (DoR — Trước khi đưa Story vào Sprint)
1. Story đã liên kết rõ ràng với `FR-*`, `BR-*` và `AC-*`.
2. Dependencies kỹ thuật và `Open Questions` (`OQ-*`) liên quan của story đã được chốt (không còn `Pending` P0 chặn triển khai).
3. Schema DB, API Contract (`/api/...`) và Security Controls (`SEC-*`) liên quan đã được xác định trong docs.
4. Có tiêu chí kiểm thử cụ thể (Unit / Integration / E2E / Security).

---

## 2. Definition of Done (DoD — Trước khi đóng Story / Release)
1. **Đúng Scope & AC**: Đạt 100% Acceptance Criteria của story; không tự ý mở rộng scope hoặc nâng trạng thái `Assumed`/`Pending` thành `Confirmed`.
2. **Code Quality & Types**: TypeScript `strict` không lỗi (`tsc --noEmit`), không dùng `any` bừa bãi; ESLint pass; mọi ranh giới dữ liệu validate bằng Zod.
3. **Security & Privacy**: Không lộ API key/secret ở client/log/response; mọi query/mutation kiểm tra ownership ở server + có RLS policy tương ứng; dữ liệu user/AI được cô lập untrusted data.
4. **Testing thực tế**: Đã chạy Vitest (business rules, authZ, adapter normalization) và Playwright (luồng chính + responsive mobile/desktop khi có UI) sau lần sửa cuối và tất cả pass.
5. **Database & Env**: Mọi thay đổi DB có Drizzle migration reviewable; `.env.example` cập nhật nếu thêm biến mới.
6. **Documentation**: Cập nhật tài liệu `.md`, `openapi.yaml` hoặc `decision-log.md` nếu có thay đổi hợp đồng.
7. **Zero P0/P1**: Không tồn tại lỗi P0/P1 đã biết.
