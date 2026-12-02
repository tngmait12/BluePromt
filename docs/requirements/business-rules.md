# Business Rules — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [functional-specification.md](file:///d:/Project/BluePromt/docs/requirements/functional-specification.md), [user-flows.md](file:///d:/Project/BluePromt/docs/requirements/user-flows.md)

---

## 1. Mục tiêu và Phạm vi

Tài liệu này định nghĩa các quy tắc nghiệp vụ bất biến (Business Rules) mà mọi tầng hệ thống (UI, Server Actions/API, Domain Services, Database) của PromptForge phải tuân thủ.

---

## 2. Danh mục Business Rules

| Rule ID | Tên quy tắc | Mô tả chi tiết & Ràng buộc thực thi | Luồng / FR liên quan | Cách kiểm chứng |
| --- | --- | --- | --- | --- |
| `BR-001` | **Không tự nâng trạng thái Decision** | Các mục `Assumed` hoặc `Pending` tuyệt đối không được hệ thống hoặc AI tự động chuyển thành `Confirmed`. Chỉ thao tác xác nhận tường minh của user chủ sở hữu mới được phép chuyển sang `Confirmed`. | `FLOW-D`, `FLOW-H`, `FLOW-I`, `FR-SC-002`, `FR-PP-004` | Unit test state transition + UI/API integration test. |
| `BR-002` | **Ràng buộc Prerequisite khi Approve Phase** | Một `workflow_phases` có danh sách `dependencies` không thể chuyển sang `approval_status = 'approved'` nếu tồn tại bất kỳ prerequisite phase nào chưa ở trạng thái `approved`. Ngoài ra, đồ thị phụ thuộc không được chứa chu trình (DAG). | `FLOW-J`, `FR-WG-002`, `FR-WG-004` | Domain unit test + API `409 PREREQUISITE_NOT_MET` test. |
| `BR-003` | **Tính bất biến của Prompt Version** | Sau khi `prompt_versions` được lưu, các trường nội dung (`content`, `system_prompt`, `variables_schema`, `version_number`) là bất biến (immutable). Mọi chỉnh sửa hoặc thao tác Restore đều phải tạo một `prompt_versions` mới với `version_number` tăng dần. | `FLOW-E`, `FR-PS-006` | DB/Service test xác nhận không có `UPDATE` nội dung trên `prompt_versions`. |
| `BR-004` | **Truy xuất nguồn gốc Execution đầy đủ** | Mọi `execution_runs` bắt buộc phải liên kết tới `prompt_version_id`, `provider`, `model`, và `context_snapshot_id` (nếu thực thi trong ngữ cảnh project/phase V1.1). Không cho phép chạy prompt "vô danh" không có `prompt_version_id`. | `FLOW-F`, `FLOW-J`, `FR-PS-008`, `FR-CM-002` | Zod validation + DB foreign key constraints (`NOT NULL` cho `prompt_version_id`, `provider`, `model`). |
| `BR-005` | **Ownership & Server-side Authorization** | Người dùng chỉ được đọc, tạo, sửa, xóa mềm, export hoặc thực thi tài nguyên thuộc quyền sở hữu của họ (`resource.user_id === session.user.id`). Kiểm tra bắt buộc ở server layer; PostgreSQL RLS là lớp bảo vệ bổ sung. | `FLOW-A`..`FLOW-L`, `FR-UM-004` | Cross-user authorization tests (User A truy cập tài nguyên User B phải bị chặn). |
| `BR-006` | **Validate AI Output trước khi dùng** | Mọi dữ liệu có cấu trúc trả về từ AI (phân tích prompt, trích xuất requirement, clarification, evaluation, roadmap) phải được parse qua Zod schema. Dữ liệu không hợp lệ bị từ chối, không lưu vào DB và không dùng làm input cho bước sau. | `FLOW-B`, `FLOW-C`, `FLOW-H`, `FLOW-J`, `FR-AP-004` | Adapter unit test với malformed JSON / thiếu field. |
| `BR-007` | **Không tự chạy Side-effect Tool nếu thiếu Consent** | Hệ thống không tự động thực thi hành động có tác động thay đổi trạng thái quan trọng (lưu version mới từ AI suggestion, approve phase, archive prompt, export/gửi dữ liệu ra ngoài) và tuyệt đối không chạy code hay deploy app của user. | `FLOW-C`, `FLOW-E`, `FLOW-G`, `FLOW-J` | Review luồng UI/API đảm bảo mọi side-effect đều xuất phát từ hành động xác nhận của user. |
| `BR-008` | **Cô lập Untrusted Data** | Toàn bộ nội dung do user nhập (raw prompt, variables, brief) và tài liệu ngoài phải được tách biệt khỏi system instructions của PromptForge khi gọi AI để chống prompt injection làm thay đổi vai trò hoặc rò rỉ cấu hình hệ thống. | `FLOW-B`, `FLOW-C`, `FLOW-F`, `FLOW-H`, `FLOW-I` | Prompt builder unit tests kiểm tra cấu trúc message/delimiter. |
| `BR-009` | **Bảo vệ Secrets tuyệt đối ở Server** | API keys của OpenAI, Anthropic, Gemini và Supabase service role key chỉ tồn tại ở server environment/secret manager; không bao giờ xuất hiện trong client bundle, API response, export file hoặc logs. | `FLOW-F`, `FLOW-G`, `FLOW-L`, `FR-AP-003` | Static check + response/log redaction tests. |
| `BR-010` | **Bảo toàn Snapshot khi Decision thay đổi** | Khi `decision_records` thay đổi sau khi đã tạo `context_snapshots`, hệ thống giữ nguyên snapshot cũ để bảo toàn lịch sử `execution_runs`, đồng thời đánh dấu `context_stale = true` cho các artifact/phase phụ thuộc chưa hoàn tất. | `FLOW-K`, `FR-CM-002` | Integration test thay đổi decision sau snapshot. |
