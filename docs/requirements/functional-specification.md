# Functional Specification — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu nguồn sự thật**:
  - [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md)
  - [mvp-scope.md](file:///d:/Project/BluePromt/docs/product/mvp-scope.md)
  - [decision-log.md](file:///d:/Project/BluePromt/docs/product/decision-log.md)
- **Tài liệu cùng bộ**:
  - [user-flows.md](file:///d:/Project/BluePromt/docs/requirements/user-flows.md)
  - [business-rules.md](file:///d:/Project/BluePromt/docs/requirements/business-rules.md)
  - [error-and-edge-cases.md](file:///d:/Project/BluePromt/docs/requirements/error-and-edge-cases.md)
  - [acceptance-criteria.md](file:///d:/Project/BluePromt/docs/requirements/acceptance-criteria.md)

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Chuyển hóa các Product Requirements (`FR-*`) thành đặc tả chức năng chi tiết ở mức hành vi hệ thống, ranh giới dữ liệu, phân quyền, kiểm soát lỗi và luồng tương tác cho 12 luồng nghiệp vụ trọng tâm (**Flow A → Flow L**).

### Phạm vi
Bao phủ toàn bộ các luồng **MVP/V1.0** và các luồng mở rộng **V1.1** (Workflow nhiều phase, Context Snapshots, Phase Approvals, Tech Spec review) để đảm bảo tính liên thông kiến trúc ngay từ đầu. Các hạng mục `Won't` trong MVP (Code Execution, App Deployment, BYOK, Team RBAC) không nằm trong đặc tả thực thi này.

---

## 2. Bản đồ liên kết Flows ↔ Product Requirements (`FR-*`)

| Flow ID | Tên luồng | Product Requirement IDs liên kết | Release mục tiêu |
| --- | --- | --- | --- |
| `FLOW-A` | Đăng ký, đăng nhập, logout, session expiry & onboarding | `FR-UM-001`, `FR-UM-002`, `FR-UM-003`, `FR-UM-004` | MVP/V1.0 |
| `FLOW-B` | Tạo prompt từ yêu cầu tự nhiên | `FR-PS-001`, `FR-PS-005`, `FR-PS-006`, `FR-UM-002` | MVP/V1.0 |
| `FLOW-C` | Phân tích prompt, hiển thị missing info & ambiguity | `FR-PS-002`, `FR-RA-002`, `FR-RA-003`, `FR-AP-004` | MVP/V1.0 |
| `FLOW-D` | Trả lời clarification, chấp nhận/từ chối suggestion | `FR-SC-001`, `FR-SC-002`, `FR-PP-004` | MVP/V1.0 |
| `FLOW-E` | Generate prompt, chỉnh sửa, lưu, version, compare & restore | `FR-PS-003`, `FR-PS-004`, `FR-PS-005`, `FR-PS-006` | MVP/V1.0 |
| `FLOW-F` | Execute prompt với provider/model; stream; retry/cancel | `FR-PS-008`, `FR-AP-001`, `FR-AP-002`, `FR-AP-004`, `FR-CM-001` | MVP/V1.0 |
| `FLOW-G` | Prompt Library: search, filter, tags, archive & export | `FR-PS-007`, `FR-PS-009`, `FR-UM-004` | MVP/V1.0 |
| `FLOW-H` | Tạo project, cập nhật brief, quản lý requirements & decisions | `FR-PP-001`, `FR-PP-002`, `FR-PP-004`, `FR-RA-001`, `FR-UM-004` | MVP/V1.0 |
| `FLOW-I` | Generate PRD/technical document & review tài liệu | `FR-SG-001`, `FR-SG-002`, `FR-PP-003`, `FR-CM-001` | MVP/V1.0 (PRD) & V1.1 (Tech Spec + Versioning) |
| `FLOW-J` | Tạo roadmap/phase, generate phase prompt, execute, review & approve | `FR-WG-001`, `FR-WG-002`, `FR-WG-003`, `FR-WG-004`, `FR-PS-008` | V1.1 |
| `FLOW-K` | Quản lý context snapshot & xử lý decision change | `FR-CM-001`, `FR-CM-002`, `FR-CM-003`, `FR-PP-004` | MVP/V1.0 (Context) & V1.1 (Snapshots) |
| `FLOW-L` | Usage quota, limit reached & provider error | `FR-AP-003`, `FR-AP-004`, `FR-PS-008` | MVP/V1.0 |

---

## 3. Ranh giới Dữ liệu & Validation (Boundary Contracts)

Mọi dữ liệu đi qua biên giới Client ↔ Server Action/API Route ↔ AI Provider Adapter đều phải được parse qua **Zod schema** trước khi xử lý nghiệp vụ hoặc lưu PostgreSQL:

1. **Input Boundary**:
   - Kiểm tra độ dài tối đa, kiểu dữ liệu, enum hợp lệ (`task_type`, `experience_mode`, `decision_status`, `export_format`).
   - Tên biến trong prompt tuân theo mẫu chuẩn `^[a-zA-Z_][a-zA-Z0-9_]*$` (tối đa 64 ký tự).
   - Dữ liệu văn bản của user (raw prompt, brief, clarification answer, project notes) được đánh dấu là **untrusted data**, không nội suy trực tiếp vào system instruction của hệ thống.
2. **AI Output Boundary**:
   - Các tác vụ có cấu trúc (`Analyze Prompt`, `Extract Requirements`, `Generate Clarification`, `Evaluate Prompt`, `Generate Roadmap`) bắt buộc AI trả về JSON khớp schema Zod tương ứng.
   - Nếu parse thất bại: hệ thống không ghi dữ liệu hỏng vào DB, thực hiện retry tối đa theo chính sách an toàn hoặc trả lỗi `INVALID_AI_STRUCTURED_OUTPUT` (chi tiết tại [error-and-edge-cases.md](file:///d:/Project/BluePromt/docs/requirements/error-and-edge-cases.md)).
3. **Output & Secret Boundary**:
   - Response về client tuyệt đối không chứa `api_key`, `env` secrets, stack trace nội bộ hoặc bản ghi thuộc `user_id` khác.

---

## 4. Mô hình Phân quyền & Kiểm soát Truy cập (Authorization Model)

- **Nguyên tắc cốt lõi**: Server-side authorization kiểm tra `session.user.id === resource.user_id` (hoặc thông qua `project.user_id` với tài nguyên con của project) trước mọi đọc/ghi/xóa. PostgreSQL RLS là lớp bảo vệ thứ hai.
- **Phạm vi tài nguyên cá nhân (MVP/V1.0 & V1.1)**:
  - `user_profiles`: chỉ chính user (`id === session.user.id`).
  - `prompts`, `prompt_versions`, `execution_runs`: chỉ `prompt.user_id === session.user.id` và `execution_runs.user_id === session.user.id`.
  - `projects`, `project_requirements`, `decision_records`, `context_snapshots`, `project_documents`, `workflow_phases`: chỉ `project.user_id === session.user.id`.
  - `usage_ledger` / `quota_counters`: chỉ đọc usage của chính mình; ghi/cộng dồn chỉ thực hiện bởi server logic sau khi xác thực.

---

## 5. Đặc tả Audit Trail & Events chuẩn

Mọi hành động làm thay đổi trạng thái hoặc tiêu thụ tài nguyên AI phải ghi nhận event có cấu trúc tối thiểu:
- `event_id`, `event_type`, `actor_user_id`, `resource_type`, `resource_id`, `metadata` (không chứa secret hoặc raw PII nhạy cảm), `created_at`.

Danh sách nhóm event chính:
- `auth.*`: `user_signed_up`, `user_logged_in`, `user_logged_out`, `session_expired`, `onboarding_completed`.
- `prompt.*`: `prompt_created`, `prompt_analyzed`, `prompt_generated`, `prompt_version_saved`, `prompt_restored`, `prompt_archived`, `prompt_exported`.
- `execution.*`: `execution_started`, `execution_succeeded`, `execution_failed`, `execution_cancelled`, `execution_retried`.
- `workspace.*`: `project_created`, `brief_updated`, `requirements_extracted`, `clarification_answered`, `decision_status_changed`, `document_generated`, `document_reviewed`.
- `workflow.*` *(V1.1)*: `roadmap_generated`, `phase_prompt_generated`, `phase_approved`, `phase_rejected`, `context_snapshot_created`, `context_stale_flagged`.
- `quota.*`: `quota_warning_triggered`, `quota_limit_reached`, `provider_error_normalized`.
