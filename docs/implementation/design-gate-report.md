# Sprint 0 Design Gate Report — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày đánh giá**: 2026-12-01
- **Phạm vi kiểm tra**: Đối chiếu chéo toàn bộ tài liệu Sprint 0 (`docs/project/`, `docs/product/`, `docs/requirements/`, `docs/architecture/`, `docs/database/`, `docs/ai/`, `docs/api/`, `docs/workflows/`, `docs/security/`, `docs/design/`, `docs/implementation/`).

---

## 1. Kết quả Kiểm tra Nhất quán (Cross-Document Mismatch Audit)

| ID | Phát hiện / Mismatch | Tài liệu liên quan | Trạng thái xử lý |
| --- | --- | --- | --- |
| `MIS-001` | Tên thực thể logic `execution_runs` trong PRD vs tên bảng vật lý `prompt_executions` trong Database & API docs. | `product-specification.md` vs `data-dictionary.md`, `endpoint-contracts.md` | **Đã ghi nhận (Minor)**: Giữ `prompt_executions` làm tên bảng/API chuẩn khi triển khai; cập nhật tham chiếu chéo khi chạm PRD. |
| `MIS-002` | `product-specification.md` (§5) liệt kê `current_version_id` trên `prompts`, trong khi `database-design.md` (§3.1) loại bỏ FK vòng bằng `latest_version_number`. | `product-specification.md` vs `database-design.md`, `data-dictionary.md` | **Đã ghi nhận (Minor)**: Áp dụng `latest_version_number` theo `database-design.md` để tránh circular FK. |
| `MIS-003` | `PRD` vs `V1.1` scope cho `project_documents`: V1.0 có sinh/lưu/export PRD, V1.1 mới có document versioning đầy đủ & Tech Spec. | `mvp-scope.md` vs `data-dictionary.md` | **Nhất quán**: Bảng `project_documents` + `document_versions` có thể tạo từ Sprint 1/5, V1.0 chỉ hiển thị bản nháp PRD mới nhất và V1.1 mở UI versioning + Tech Spec. |

---

## 2. Danh sách P0 Blockers / Pending Decisions Cần Chốt Trước Sprint 1

Dù phần thiết kế kiến trúc, database, AI, API, bảo mật và UI/UX đã đầy đủ và nhất quán, vẫn còn các quyết định hạ tầng/sản phẩm cấp `Pending` trong [open-questions.md](file:///d:/Project/BluePromt/docs/project/open-questions.md) chặn việc khởi tạo Sprint 1 thực tế nếu chưa được PO xác nhận:

1. **`OQ-001` (P0 cho `ST-101`)**: Xác nhận dùng `pnpm` (`12.25.1` đã có sẵn) hay `npm` làm package manager chính thức.
2. **`OQ-003` (P0 cho `ST-102`)**: Xác nhận dùng **Supabase Cloud dev project** hay **Supabase Local CLI (Docker)** cho môi trường phát triển & chạy migrations.
3. **`OQ-002` (P1 cho `ST-101`)**: Xác nhận khởi tạo `git init` và remote repository.
4. **`OQ-005`, `OQ-006`, `OQ-007` (Cần xác nhận `Assumed` → `Confirmed` trước Sprint 2–3)**: Xác nhận dùng server-managed keys (`DEC-A-002`), UI locale (`DEC-A-004`), và bắt buộc đăng nhập (`DEC-A-003`).

---

## 3. Kết luận Design Gate

### **Trạng thái: `NOT READY`** *(Chờ xác nhận P0 Pre-Sprint-1: `OQ-001` và `OQ-003`)*

- **Lý do**: Theo nguyên tắc *"Chỉ kết luận READY khi không còn blocker kiến trúc/sản phẩm P0"* và *"Không tự biến Assumed/Pending thành Confirmed"*, kiến trúc kỹ thuật và đặc tả **không còn blocker thiết kế**, nhưng **chưa thể chạy scaffold và migration thực tế ở Sprint 1** nếu `OQ-001` (package manager) và `OQ-003` (Supabase dev environment + credentials) vẫn ở trạng thái `Pending`.
- **Điều kiện chuyển sang `READY FOR IMPLEMENTATION`**: Ngay khi PO xác nhận `OQ-001` và `OQ-003` (và tùy chọn chốt `OQ-002`, `OQ-005`–`OQ-007`), trạng thái tự động đạt **READY FOR IMPLEMENTATION** để bắt đầu **Sprint 1 (`ST-101` → `ST-104`)**.
