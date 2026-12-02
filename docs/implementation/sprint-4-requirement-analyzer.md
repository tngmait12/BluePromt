# Sprint 4 — Requirement Analyzer và Clarification

Prompt 18 triển khai luồng từ brief đã lưu đến yêu cầu có cấu trúc, câu hỏi làm rõ, nhật ký quyết định và ngữ cảnh đã qua kiểm tra để dùng ở bước kế tiếp. `/projects` có các thao tác tạo, mở và lưu brief cần cho luồng này. Trang Requirements cho phép duyệt bản trích xuất, thêm hoặc sửa yêu cầu, trả lời và xem các phần đang bị chặn. Trang Decisions hiển thị câu trả lời, trạng thái, người thực hiện và thời điểm thay đổi.

Phạm vi dựa trên `FR-RA-001`–`004`, `FR-SC-001`–`002`, `BR-001`, `BR-005`–`008`, `AC-D-01`–`02` và phần liên quan của `AC-H-01`–`03`. Prompt 18 đưa phát hiện mâu thuẫn vào sprint này. Project Planner đầy đủ và Context Foundation thuộc Prompt 19. Xem [Product Specification](../product/product-specification.md), [Business Rules](../requirements/business-rules.md), [Acceptance Criteria](../requirements/acceptance-criteria.md) và [System Architecture](../architecture/system-architecture.md).

## Luồng xử lý

1. Mở **Projects**, tạo dự án hoặc chọn dự án đã có. Lưu brief ở trang **Tổng quan**, sau đó mở **Yêu cầu và làm rõ** và chọn **Phân tích brief**.
2. `requirement_extraction` phân nhóm mục tiêu, đối tượng sử dụng, bối cảnh, yêu cầu chức năng, yêu cầu phi chức năng, đầu vào và đầu ra, ràng buộc, phụ thuộc, tiêu chí chấp nhận, giả định và thông tin chưa rõ.
3. `ambiguity_detection` phát hiện thiếu thông tin, mơ hồ, yêu cầu ngoài phạm vi và tuyên bố chưa kiểm chứng. `conflict_detection` chạy song song sau bước trích xuất để tìm các yêu cầu mâu thuẫn. Phát hiện giữ mã yêu cầu liên quan, lý do và trích dẫn từ brief khi có.
4. `suggestion_generation` chạy khi có phát hiện cần hỏi. Server ưu tiên mục `critical`, rồi `material`, và ưu tiên architecture, scope, data/security và user journey trong cùng mức. Tối đa bốn câu hỏi có thể gom các vấn đề liên quan, mỗi câu có hai hoặc ba lựa chọn với ưu và nhược điểm. Các mục thông tin vẫn hiển thị để review. Server từ chối kết quả AI bỏ sót câu hỏi cho phát hiện `critical`.
5. Người dùng chỉnh sửa rồi lưu hoặc loại từng đề xuất yêu cầu. Làm rõ yêu cầu là thao tác riêng, từ đó người dùng xác nhận, dùng tạm hoặc từ chối phương án. Xem lịch sử ở **Nhật ký quyết định**.

Các tác vụ dùng `AIProviderPort`, adapter server-side và mặc định Gemini từ task registry. Brief và kết quả AI trước đó đi trong user message. Zod kiểm tra input/output và server kiểm tra tính duy nhất của mã, liên kết giữa các thực thể, nguồn trích dẫn và hợp lệ của mặc định. Ghi dữ liệu phân tích sau khi toàn bộ chuỗi đã hợp lệ. Timeout tổng của Analyzer là 55 giây trong giới hạn route 60 giây. Xem [AI task registry](../ai/ai-task-registry.md) và [hợp đồng API](../api/endpoint-contracts.md#nhóm-4-development-workspace-projects-requirements-clarifications-decisions-documents).

## Trạng thái và tiếp tục

| Trạng thái phân tích | Hành vi |
| --- | --- |
| `Clear` | Có thể chuẩn bị ngữ cảnh cho bước tiếp theo. |
| `Ambiguous` | Có thể tiếp tục với các mục còn mở. Giao diện hiển thị mặc định trước khi người dùng chọn **Tiếp tục với giả định**. **Tiếp tục và để ngỏ** giữ câu hỏi ở `Pending`. |
| `Blocked` | Câu hỏi bắt buộc cần được `Confirmed`. API continuation trả `409 PREREQUISITE_NOT_MET`. `blockedRequirementCodes` chỉ ra yêu cầu phụ thuộc và `globalBlock` đánh dấu vấn đề cấp dự án. Duyệt yêu cầu và xử lý các câu hỏi khác vẫn khả dụng. |

Câu hỏi mới có decision `Pending`, các phương án AI có nhãn `Assumed`. Câu hỏi tùy chọn có thể dùng mặc định hoặc phương án khác ở `Assumed`. `Rejected` giữ lại lựa chọn từ chối và vẫn cần xác nhận nếu câu hỏi bắt buộc. Chủ sở hữu phải xác nhận nội dung cụ thể trước khi chuyển sang `Confirmed`. Việc chọn phương án và xác nhận bằng nút là hai thao tác. Ghi câu trả lời, trạng thái và lịch sử trong cùng transaction, với actor từ session và timestamp từ server.

Continuation trả brief, yêu cầu đã lưu, các câu trả lời xác nhận kèm phát hiện liên quan, giả định và vấn đề còn mở. Câu trả lời giải quyết phát hiện phân tích. Người dùng có thể sửa yêu cầu đã lưu để phản ánh nội dung đã chốt. Continuation chuẩn bị đầu vào cho phase sau, còn tạo PRD hoặc chạy workflow thuộc các prompt tiếp theo.

## Dữ liệu và lỗi

- Migration `0004_requirement_analyzer` thêm `project_analyses` và revision của brief, mở rộng các bảng requirement, question, suggestion, answer và decision hiện có. Với dữ liệu cũ, brief bắt đầu ở revision `1`, requirement chưa có nhóm dùng `functional`, và trường actor mới có thể rỗng ở câu trả lời cũ.
- Mỗi revision có tối đa một bản phân tích đã lưu. Lần phân tích lại cùng revision trả kết quả đã có. Sửa brief chuyển sang revision mới và giữ lịch sử cũ dưới nhãn **Brief cũ**. Kết quả AI đến sau khi brief đổi nhận `409`. Các mutation của cùng project dùng khóa dòng theo owner. Retry với cùng phương án và trạng thái hiện hành trả kết quả đã có.
- Server giới hạn mọi truy vấn theo owner và project. RLS giới hạn quyền đọc theo owner. Migration thu hồi quyền ghi trực tiếp trên các bảng của luồng khỏi `anon` và `authenticated`. Runtime server dùng role ghi được qua `DATABASE_URL`. Xem [RLS policy matrix](../database/rls-policy-matrix.md).
- Brief trống hoặc payload không hợp lệ trả `400`. Truy cập không có session trả `401`, còn project hoặc câu hỏi ngoài phạm vi trả `404`. Output AI sai schema hoặc sai liên kết trả `502` sau các lần thử hợp lệ. Giao diện giữ brief và hiển thị lỗi để người dùng tải lại hoặc thử lại.

## Kiểm thử

| Bằng chứng | Nội dung |
| --- | --- |
| `requirement-evaluation-fixtures.ts` và `requirement-analyzer.test.ts` | Bốn brief `clear`, `ambiguous`, `blocked`, `conflict` với câu trả lời AI cố định. Kiểm tra nguồn trích dẫn, mã mâu thuẫn, câu hỏi bắt buộc và output AI cố gắng tự xác nhận. |
| `workspace.integration.test.ts` | Route Handler thực tế với PostgreSQL cô lập. Kiểm tra owner, quyền ghi trực tiếp, duyệt yêu cầu, `Pending`/`Assumed`/`Confirmed`/`Rejected`, ghi actor và timestamp, lịch sử append-only, retry và brief revision. |
| `requirements-workspace.test.tsx` | Kiểm tra mặc định hiện trước khi tiếp tục, lựa chọn phương án chưa ghi quyết định và thao tác xác nhận mới mở luồng bắt buộc. |
| Chrome, viewport 390 × 844 | Chạy production build với phiên Supabase mô phỏng và PostgreSQL cô lập. Kiểm tra chuyển hướng khi chưa đăng nhập, tạo dự án, mở màn làm rõ, tiếp tục với mặc định, xác nhận và xem lịch sử quyết định. |

Lint, TypeScript, production build và 72 test đã qua. Drizzle xác nhận schema khớp migration. Kiểm tra nâng cấp `0003 → 0004` giữ lại dữ liệu project, requirement, câu trả lời và quyết định đã lưu.

`pnpm test` chạy fixture và component tests. Đặt `PROMPTFORGE_WORKSPACE_TEST_DATABASE_URL` trỏ tới database PostgreSQL loopback trống tên `promptforge_workspace_test` để chạy integration suite. Suite tự chạy migrations và dùng fixture cho AI. Môi trường Supabase đích, phiên thật và chất lượng phân tích qua provider live cần smoke riêng.
