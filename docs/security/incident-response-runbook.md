# Incident Response Runbook — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Quy trình Xử lý Sự cố Bảo mật

### Kịch bản 1: Nghi ngờ lộ AI Provider API Key (`OPENAI_*` / `ANTHROPIC_*` / `GOOGLE_*`)
1. **Cô lập ngay (Containment)**: Thu hồi (revoke) key bị ảnh hưởng trên console của OpenAI / Anthropic / Google AI Studio ngay lập tức.
2. **Thay thế (Rotation)**: Tạo key mới, cập nhật biến môi trường trên Vercel và trigger redeploy.
3. **Điều tra**: Kiểm tra billing dashboard của vendor và `provider_request_logs` để xác định thời điểm sử dụng bất thường; kiểm tra Git history / build artifacts tìm nguyên nhân rò rỉ.

### Kịch bản 2: Phát hiện Lỗ hổng IDOR / Cross-Tenant Data Access
1. **Cô lập**: Tạm vô hiệu hóa endpoint bị ảnh hưởng (trả `503` hoặc feature flag) nếu đang bị khai thác.
2. **Khắc phục**: Bổ sung server-side ownership check + kiểm tra lại RLS policy trên bảng liên quan; viết regression test (`SEC-02`) trước khi mở lại.
3. **Đánh giá tác động**: Kiểm tra audit logs xem có truy cập chéo `user_id` thực tế nào xảy ra không để thông báo cho người dùng bị ảnh hưởng nếu có.

### Kịch bản 3: Bất thường Chi phí / Abuse (Denial of Wallet)
1. **Cô lập**: Hạ ngưỡng `daily_request_limit` / `monthly_token_limit` trong `usage_quotas` hoặc tạm khóa tài khoản lạm dụng trên Supabase Auth.
2. **Kiểm tra**: Rà soát `usage_records` và `quota_events` tìm tài khoản/IP bất thường; siết rate limit nếu cần.
