# Indexing & Query Guidelines — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [data-dictionary.md](file:///d:/Project/BluePromt/docs/database/data-dictionary.md)

---

## 1. Chiến lược Index trọng tâm

| Nhóm truy vấn | Index thiết kế | Lý do |
| --- | --- | --- |
| Danh sách Prompt Library (chưa archive) | `prompts (user_id, updated_at DESC) WHERE archived_at IS NULL` | Partial index giảm kích thước index và tăng tốc màn hình Library mặc định. |
| Lọc Prompt theo `task_type` | `prompts (user_id, task_type)` | Hỗ trợ filter nhanh theo loại tác vụ. |
| Lấy phiên bản mới nhất / lịch sử version | `prompt_versions (prompt_id, version_number DESC)` | Thay thế cho circular FK; lấy `v_latest` với `LIMIT 1` cực nhanh. |
| Lọc theo Tag | `prompt_tags (tag_id, prompt_id)` + `UNIQUE tags (user_id, lower(name))` | Tìm prompt theo tag và chống trùng tên tag khác hoa/thường. |
| Lịch sử Execution theo User / Version | `prompt_executions (user_id, created_at DESC)` và `(prompt_version_id, created_at DESC)` | Phục vụ trang lịch sử chạy và chi tiết từng version. |
| Chi tiết Project & Sub-resources | Index dẫn đầu bằng `project_id` trên `project_requirements`, `project_decisions`, `project_documents`, `project_phases`, `context_snapshots` | Mọi truy vấn workspace đều scoped theo `project_id`. |
| Tính Quota theo ngày/tháng | `usage_records (user_id, created_at DESC)` + bảng tổng hợp `usage_quotas (user_id PK)` | Kiểm tra quota O(1) qua `usage_quotas` thay vì `SUM()` toàn bảng `usage_records` mỗi request. |

---

## 2. Quy tắc Viết Query (Query Guidelines)

1. **Bắt buộc Ownership Scope**: Mọi query trong `infrastructure/repositories/` phải nhận `userId` từ Application layer và đặt điều kiện `eq(table.userId, userId)` (hoặc `INNER JOIN` tới bảng cha có `userId`), không ỷ lại hoàn toàn vào RLS.
2. **Pagination bắt buộc**: Danh sách `prompts`, `prompt_executions`, `usage_records`, `provider_request_logs` phải dùng cursor hoặc limit/offset có giới hạn tối đa (ví dụ `limit <= 100`), không `SELECT *` không giới hạn.
3. **Projections rõ ràng**: Chỉ chọn các cột cần thiết cho màn hình danh sách (tránh tải `content` hoặc `output_text` dài hàng chục KB khi chỉ render danh sách tiêu đề).
4. **Transactions cho thao tác đa bảng**: Khi tạo `Prompt` + `PromptVersion v1` hoặc cập nhật `project_decisions` + ghi `decision_history`, bắt buộc bọc trong `db.transaction(async (tx) => ...)` để đảm bảo tính nguyên tử (atomicity).
5. **Không N+1 Queries**: Dùng `JOIN` hoặc batch `inArray()` khi nạp tags hoặc model metadata cho danh sách prompt/execution.
