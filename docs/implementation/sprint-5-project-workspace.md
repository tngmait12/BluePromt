# Sprint 5 — Project Workspace và Project Context Foundation

Prompt 19 mở rộng Development Workspace để chủ dự án lưu brief, quản lý phạm vi, ghi quyết định và đọc ngữ cảnh riêng của từng project. Luồng dùng lại App Shell, Supabase Auth, Drizzle và Requirement Analyzer đã triển khai. Phạm vi tương ứng `FR-PP-001`, `FR-PP-002`, `FR-PP-004`, `FR-CM-001`, `AC-H-01`–`03`, `BR-001`, `BR-005` và phần đánh dấu tài liệu phụ thuộc của `BR-010`. Xem [Product Specification](../product/product-specification.md), [Business Rules](../requirements/business-rules.md) và [Sprint 4](sprint-4-requirement-analyzer.md).

## Luồng người dùng

1. Mở **Projects** để tạo dự án hoặc lọc danh sách đang hoạt động và đã lưu trữ. **Tổng quan** hiển thị tiến độ yêu cầu, quyết định và trạng thái phân tích brief.
2. Nhập tên, mô tả, tầm nhìn, đối tượng sử dụng, nền tảng, ràng buộc và mục tiêu. Dán nội dung brief có sẵn vào trường văn bản nếu cần. Văn bản dán được lưu cùng các trường có cấu trúc và dùng chung cho Analyzer. Các trường có cấu trúc và văn bản dán dùng tổng ngân sách 12.000 ký tự.
3. Trong **Yêu cầu và làm rõ**, thêm hoặc sửa tính năng, yêu cầu phi chức năng, quy tắc nghiệp vụ và tiêu chí chấp nhận. Các nhóm trích xuất Sprint 4 vẫn có thể dùng trong yêu cầu đã lưu. Yêu cầu có mã ổn định, ưu tiên, trạng thái, liên kết tùy chọn tới quyết định cùng project và lịch sử chỉnh sửa.
4. Trong **Nhật ký quyết định**, tạo hoặc sửa quyết định thủ công, lọc theo trạng thái và xem lịch sử. Quyết định sinh từ câu hỏi làm rõ được cập nhật qua câu hỏi tương ứng để đồng bộ phần continuation.
5. **Tài liệu** mở phiên bản mới nhất đã lưu trong project. Nội dung Markdown hiện ở dạng văn bản và có chỉ báo khi ngữ cảnh đã thay đổi. Sinh và quản lý phiên bản tài liệu thuộc Prompt 20.
6. Chọn **Lưu trữ dự án** và xác nhận để chuyển workspace sang chế độ chỉ đọc. Có thể mở lại từ bộ lọc **Đã lưu trữ** để xem brief, yêu cầu, quyết định, lịch sử và tài liệu.

## Quy tắc trạng thái và ngữ cảnh

- Yêu cầu có `pending`, `assumed`, `confirmed`, `rejected`. Yêu cầu mới mặc định `pending`. Duyệt đề xuất AI tạo `pending`, hoặc `assumed` cho nhóm giả định. Thao tác xác nhận phạm vi gửi tường minh `confirmed`. Nếu API sửa nội dung của yêu cầu đã xác nhận và bỏ `status`, yêu cầu quay về `pending`.
- Quyết định giữ `Pending`, `Assumed`, `Confirmed`, `Rejected`. Xác nhận cần có nội dung và hành động của owner. Đổi nội dung hoặc chủ đề đã `Confirmed` mà bỏ `status` đưa quyết định về `Pending`. Mỗi thay đổi lưu dữ liệu trước/sau, actor lấy từ session, timestamp từ server và lý do nếu được cung cấp. Quyết định thủ công và quyết định từ clarification dùng chung bảng lịch sử append-only.
- `GET /api/projects/{projectId}/context` tổng hợp brief, yêu cầu và quyết định theo trạng thái, trạng thái phân tích và ghi chú đang hoạt động trong cùng transaction. Các quyết định làm rõ từ brief cũ vẫn có trong nhật ký. Ngữ cảnh hiện hành dùng quyết định làm rõ của revision hiện tại và các quyết định thủ công.
- Đổi brief làm tăng `briefRevision` và giữ kết quả phân tích cũ. Đổi tên, brief, yêu cầu hoặc quyết định đánh dấu `contextStale` cho tài liệu cùng project có phiên bản mới nhất chưa `approved`. Phiên bản tài liệu bất biến. Tất cả dữ liệu brief và context vẫn là dữ liệu đầu vào không đáng tin cậy khi truyền vào AI.

## API và migration

| Phạm vi | Endpoint |
| --- | --- |
| Project | `GET/POST /api/projects`, `GET/PATCH /api/projects/{projectId}`. Archive dùng `PATCH` với `status: archived` và trả cùng bản ghi khi gọi lại. |
| Requirements | `GET/POST .../requirements`, `GET/PATCH .../requirements/{requirementId}`. Route phân tích và duyệt của Sprint 4 tiếp tục hoạt động. |
| Decisions | `GET/POST .../decisions`, `PATCH .../decisions/{decisionId}`, route trả lời clarification cho quyết định từ AI. |
| Context và tài liệu | `GET .../context`, `GET .../documents`, `GET .../documents/{documentId}`. |

Migration `0005_project_planner` bổ sung brief có cấu trúc, `archivedAt`, bốn trạng thái requirement, khóa ngoại liên kết quyết định theo cặp `project_id` và `decision_id`, lịch sử yêu cầu và metadata lịch sử quyết định. Brief cũ vẫn giữ nguyên văn bản. Trạng thái cũ đã hợp lệ được giữ dưới dạng chữ thường. Yêu cầu giả định cũ nhận `assumed`, các trạng thái cũ còn lại nhận `pending`. Project đã lưu trữ dùng thời điểm cập nhật cũ làm `archivedAt`.

API dựa trên actor đã xác thực và luôn giới hạn tài nguyên con theo project. Khi dùng sai project, kể cả hai project có cùng owner, server trả `404`. RLS bổ sung giới hạn đọc theo owner. Migration bảo vệ lịch sử khỏi sửa/xóa và chuyển quyền ghi context, tài liệu và lịch sử sang kết nối server. Các thao tác ghi dùng khóa project. UI gửi timestamp hiện hành khi sửa để phát hiện ghi đè từ bản cũ. Xem [hợp đồng API](../api/endpoint-contracts.md) và [ma trận RLS](../database/rls-policy-matrix.md).

## Kiểm thử

- `workspace.integration.test.ts` chạy Route Handler với PostgreSQL cô lập và provider fixture. Các ca kiểm tra tạo/sửa/archive, import thủ công, quyết định có lịch sử, phân biệt trạng thái phạm vi, tài liệu stale và chặn truy cập chéo owner hoặc chéo project.
- Chạy `pnpm test` cho unit/component tests. Để chạy suite PostgreSQL, đặt `PROMPTFORGE_WORKSPACE_TEST_DATABASE_URL` trỏ tới database loopback trống `promptforge_workspace_test`. Migrations chạy trong suite trước khi tạo fixture.
- Lint, typecheck, production build và 75 kiểm thử đã qua. Drizzle xác nhận schema khớp migration. Kiểm tra nâng cấp `0004 → 0005` trên PostgreSQL cô lập xác nhận giữ brief và decision history, đồng thời chuyển đúng trạng thái cũ.
- Chrome ở viewport 390 × 844 với phiên đăng nhập mô phỏng đã kiểm tra tạo project, dán brief, xác nhận requirement, xem lịch sử yêu cầu và quyết định, trạng thái tài liệu trống và lưu trữ project.

Nhập tài liệu nâng cao và versioning tài liệu thuộc các prompt tiếp theo. Kiểm chứng trên Supabase đích cần được thực hiện trước khi đưa migration vào môi trường đó.
