# Acceptance Criteria — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [user-flows.md](file:///d:/Project/BluePromt/docs/requirements/user-flows.md), [business-rules.md](file:///d:/Project/BluePromt/docs/requirements/business-rules.md)

---

## 1. Bảng Acceptance Criteria chi tiết (Flow A → Flow L)

| AC ID | Flow | FR / BR liên kết | Release | Điều kiện kiểm chứng (Given / When / Then) |
| --- | --- | --- | --- | --- |
| `AC-A-01` | `FLOW-A` | `FR-UM-001` | MVP/V1.0 | **Given** user hợp lệ, **When** đăng nhập thành công, **Then** server cấp phiên hợp lệ và điều hướng vào workspace; request chưa đăng nhập tới API bảo vệ trả `401`. |
| `AC-A-02` | `FLOW-A` | `FR-UM-002` | MVP/V1.0 | **Given** user mới đăng ký, **When** hoàn tất onboarding hoặc bỏ qua, **Then** `user_profiles` lưu `experience_mode` (`general` mặc định) và UI điều chỉnh độ chi tiết tương ứng. |
| `AC-A-03` | `FLOW-A` | `FR-UM-001` | MVP/V1.0 | **Given** phiên hết hạn khi user đang soạn draft, **When** gửi request, **Then** hệ thống báo `AUTH_REQUIRED` nhưng giữ nguyên nội dung draft trên client để không mất dữ liệu. |
| `AC-A-04` | `FLOW-A` | `FR-UM-004`, `BR-005` | MVP/V1.0 | **Given** User A và User B, **When** User A truy cập `prompt_id` hoặc `project_id` của User B qua API, **Then** server từ chối (`403`/`404`) dù biết ID chính xác. |
| `AC-B-01` | `FLOW-B` | `FR-PS-001` | MVP/V1.0 | **Given** yêu cầu tự nhiên hợp lệ, **When** tạo prompt, **Then** hệ thống phân loại `task_type`, validate AI output qua Zod và tạo `prompt_versions` v1. |
| `AC-B-02` | `FLOW-B` | `FR-PS-001` | MVP/V1.0 | **Given** input rỗng hoặc vượt giới hạn, **When** submit, **Then** hệ thống trả `400 VALIDATION_ERROR` và không gọi AI provider. |
| `AC-B-03` | `FLOW-B` | `FR-PS-005` | MVP/V1.0 | **Given** user chọn tạo thủ công, **When** lưu, **Then** tạo `prompt_versions` v1 với `source_type = 'manual'` mà không cần gọi AI. |
| `AC-C-01` | `FLOW-C` | `FR-PS-002`, `BR-006` | MVP/V1.0 | **Given** prompt có điểm mơ hồ/thiếu thông tin, **When** chạy Analyze, **Then** hiển thị có cấu trúc `missing_information`, `ambiguities` và `suggestions` đã qua Zod validation. |
| `AC-C-02` | `FLOW-C` | `FR-PS-002`, `BR-007` | MVP/V1.0 | **Given** kết quả Analyze đã trả về, **When** user chưa bấm áp dụng, **Then** nội dung prompt hiện tại không bị tự động sửa đổi. |
| `AC-D-01` | `FLOW-D` | `FR-SC-001`, `FR-SC-002` | MVP/V1.0 | **Given** câu hỏi làm rõ ở trạng thái `Pending`, **When** user chấp nhận gợi ý tạm hoặc xác nhận, **Then** trạng thái lưu đúng `Assumed` hoặc `Confirmed` (hoặc `Rejected` nếu từ chối). |
| `AC-D-02` | `FLOW-D` | `BR-001` | MVP/V1.0 | **Given** bản ghi `Assumed` hoặc `Pending`, **When** chạy bất kỳ tác vụ AI nào, **Then** hệ thống không tự động chuyển bản ghi đó thành `Confirmed`. |
| `AC-E-01` | `FLOW-E` | `FR-PS-003`, `FR-PS-005` | MVP/V1.0 | **Given** prompt và dữ liệu clarification, **When** chạy Generate/Optimize, **Then** sinh prompt mới có cấu trúc và tự nhận diện biến `{{variable}}` trên Editor. |
| `AC-E-02` | `FLOW-E` | `FR-PS-006`, `BR-003` | MVP/V1.0 | **Given** `Prompt` đã có v1, **When** user sửa và Save, **Then** tạo `v2` mới và nội dung `v1` vẫn giữ nguyên 100%. |
| `AC-E-03` | `FLOW-E` | `FR-PS-006` | MVP/V1.0 | **Given** `Prompt` có >= 2 versions, **When** chọn Compare, **Then** hiển thị rõ sự khác biệt giữa 2 versions. |
| `AC-E-04` | `FLOW-E` | `FR-PS-006`, `BR-003` | MVP/V1.0 | **Given** user chọn Restore `v1` khi đang ở `v3`, **When** xác nhận, **Then** tạo `v4` (`source_type = 'restored'`) có nội dung giống `v1`, giữ nguyên `v1`, `v2`, `v3`. |
| `AC-F-01` | `FLOW-F` | `FR-PS-008`, `FR-AP-001`, `BR-004` | MVP/V1.0 | **Given** `PromptVersion` có biến `{{topic}}`, **When** điền giá trị, chọn OpenAI/Anthropic/Gemini và Execute, **Then** stream kết quả về UI và lưu `execution_runs` với đủ `prompt_version_id`, `provider`, `model`, `usage`, `status`. |
| `AC-F-02` | `FLOW-F` | `FR-PS-008` | MVP/V1.0 | **Given** đang stream kết quả, **When** user nhấn Cancel, **Then** stream dừng lại và `execution_runs` lưu `status = 'cancelled'`. |
| `AC-F-03` | `FLOW-F` | `FR-AP-004` | MVP/V1.0 | **Given** lần chạy lỗi có `retryable = true`, **When** user nhấn Retry, **Then** tạo một `execution_runs` mới độc lập, không ghi đè bản ghi lỗi cũ. |
| `AC-F-04` | `FLOW-F` | `BR-008`, `BR-009` | MVP/V1.0 | **Given** biến đầu vào chứa chuỗi prompt injection, **When** Execute, **Then** chuỗi đó bị cô lập như untrusted data và không làm lộ secret hay system instruction. |
| `AC-G-01` | `FLOW-G` | `FR-PS-007` | MVP/V1.0 | **Given** nhiều prompt trong Library, **When** tìm kiếm theo từ khóa, lọc `task_type` hoặc `tags`, **Then** chỉ trả về prompt khớp điều kiện thuộc quyền sở hữu của user. |
| `AC-G-02` | `FLOW-G` | `FR-PS-007` | MVP/V1.0 | **Given** prompt đang active, **When** user nhấn Archive, **Then** ẩn khỏi danh sách mặc định nhưng vẫn giữ nguyên `prompt_versions` và `execution_runs`. |
| `AC-G-03` | `FLOW-G` | `FR-PS-009`, `BR-009` | MVP/V1.0 | **Given** prompt hợp lệ, **When** Export `.md` hoặc `.json`, **Then** file tải về đúng định dạng và không chứa bất kỳ secret nội bộ nào. |
| `AC-H-01` | `FLOW-H` | `FR-PP-001`, `FR-RA-001` | MVP/V1.0 | **Given** user tạo Project và nhập Brief, **When** chạy Extract Requirements, **Then** sinh danh sách yêu cầu có cấu trúc để user duyệt lưu vào `project_requirements`. |
| `AC-H-02` | `FLOW-H` | `FR-PP-002`, `FR-PP-004` | MVP/V1.0 | **Given** Project đang mở, **When** user thêm/sửa requirement và decision, **Then** dữ liệu lưu gắn với `project_id` và giữ đúng trạng thái quyết định. |
| `AC-H-03` | `FLOW-H` | `FR-UM-004` | MVP/V1.0 | **Given** Project của User A, **When** User B truy cập hoặc sửa, **Then** bị chặn ở server. |
| `AC-I-01` | `FLOW-I` | `FR-SG-001`, `BR-001` | MVP/V1.0 | **Given** Project có Brief, Requirements và Decisions, **When** Generate PRD, **Then** PRD phân biệt rõ mục `Confirmed` với `Assumed`/`Pending` và cho phép chỉnh sửa/export Markdown. |
| `AC-I-02` | `FLOW-I` | `FR-SG-002`, `FR-PP-003` | V1.1 | **Given** PRD đã có, **When** Generate Tech Spec và review/lưu chỉnh sửa, **Then** tạo `project_documents` với `version_number` tăng dần. |
| `AC-J-01` | `FLOW-J` | `FR-WG-001`, `FR-WG-002` | V1.1 | **Given** PRD/Tech Spec của project, **When** Generate Roadmap, **Then** tạo các `workflow_phases` không có chu trình phụ thuộc (DAG hợp lệ). |
| `AC-J-02` | `FLOW-J` | `FR-WG-003`, `BR-004` | V1.1 | **Given** phase có prerequisite đã đạt, **When** Generate Phase Prompt và Execute, **Then** `ContextSnapshot` được đóng băng và `execution_runs` truy xuất được `context_snapshot_id` + `prompt_version_id`. |
| `AC-J-03` | `FLOW-J` | `FR-WG-004`, `BR-002` | V1.1 | **Given** Phase 2 phụ thuộc Phase 1 chưa `approved`, **When** user thử Approve Phase 2, **Then** server từ chối với `409 PREREQUISITE_NOT_MET`. |
| `AC-K-01` | `FLOW-K` | `FR-CM-002`, `BR-010` | V1.1 | **Given** `ContextSnapshot` S1 đã tạo, **When** user sửa một `DecisionRecord`, **Then** S1 không bị sửa đổi và các artifact/phase liên quan được gắn cờ `context_stale = true`. |
| `AC-K-02` | `FLOW-K` | `FR-CM-003` | V1.1 | **Given** ngữ cảnh vượt giới hạn token model, **When** lắp ghép execution context, **Then** hệ thống cảnh báo rõ trước khi gửi. |
| `AC-L-01` | `FLOW-L` | `FR-AP-003` | MVP/V1.0 | **Given** user đã đạt giới hạn quota, **When** gọi tác vụ AI, **Then** server trả `429 QUOTA_EXCEEDED`, không gọi vendor API và giữ nguyên draft của user. |
| `AC-L-02` | `FLOW-L` | `FR-AP-004`, `BR-009` | MVP/V1.0 | **Given** AI provider trả lỗi 5xx/timeout/429, **When** xử lý qua Adapter, **Then** trả `NormalizedAIError` nhất quán, không làm crash UI và không lộ API key. |
