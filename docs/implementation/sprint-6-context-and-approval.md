# Sprint 6 — Phase Prompt Generator, Context Snapshot và Approval

Prompt 22 · 2026-12-03 (Asia/Saigon)

## Dependency đã xác minh

Source tại `fe451dd` có Workspace và Decision Log từ Prompt 19, Specification Generator cùng document versions từ Prompt 20, roadmap/DAG và prerequisite guard từ Prompt 21. Phase execution tái sử dụng API Execute Prompt, provider adapter, quota và model budget có sẵn. Handover Prompt 21 vẫn ghi checkpoint từ lần triển khai trước commit `fe451dd`. Không tìm thấy `AGENTS.md` trong repo hoặc thư mục cha. Các nguồn đối chiếu gồm [Product Specification](../product/product-specification.md), [System Architecture](../architecture/system-architecture.md), [Business Rules](../requirements/business-rules.md), [Acceptance Criteria](../requirements/acceptance-criteria.md) và [triển khai Prompt 21](sprint-6-workflow-generator.md).

Ngày 2026-12-03, đối chiếu `selectDistinctOn` trong Drizzle ORM đang ghim `0.45.4`, điều kiện composite foreign key và RLS trong PostgreSQL 18. Chuỗi migration được kiểm chứng trên PostgreSQL `18.6`. [Drizzle Select](https://orm.drizzle.team/docs/select#distinct-select) · [PostgreSQL Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) · [PostgreSQL Row Security](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)

## Luồng sử dụng

1. Mở **Projects → Roadmap → Mở phase prompt và duyệt**. Đưa phase đủ prerequisite về `Ready`, chọn requirements và decisions liên quan, rồi tạo phase prompt.
2. Mở **Xem và chạy prompt** để thực thi đúng phiên bản đã lưu. **Mở bản nháp trong Studio** cho phép chỉnh sửa một bản riêng. Lượt chạy ở Roadmap dùng bản gốc đã gắn snapshot.
3. Khi phase `Running`, điền deliverables và chọn lượt chạy thành công của phiên bản hiện tại hoặc chọn kết quả nhập thủ công. **Gửi duyệt** đóng băng deliverables thành một output version và đưa phase vào `Review`.
4. Owner nhập ghi chú rồi chọn **Duyệt output**, **Yêu cầu sửa** hoặc **Từ chối**. Các thao tác đưa phase lần lượt sang `Approved`, `Running` và `Failed`. Mỗi lần gửi lại tạo output version mới. Lịch sử hiển thị version, execution nguồn nếu có, người duyệt, thời gian và ghi chú.
5. Nếu một nguồn thay đổi, Roadmap hiển thị **Cần xem lại** cho phase có snapshot liên quan và các phase downstream. Phase đã `Approved` có thể mở lại sau khi prerequisite hiện tại hợp lệ. Tạo prompt mới, kiểm tra deliverables và duyệt lại để gỡ chặn downstream.

## Chọn nguồn và ngân sách

Template `1.0.0` dựng prompt xác định với 14 mục từ Project Context đến Unresolved Questions. Context Manager thêm tên và loại project. Brief, tài liệu và deliverable upstream chỉ vào prompt khi phase khai báo input tương ứng. Tài liệu phải là approved head có digest còn khớp context nguồn. Chỉ đưa output upstream đã duyệt cho đúng deliverable key. Requirement `Confirmed` được mặc định chọn nếu khai báo input `confirmed_requirements`. Owner có thể giới hạn tập này. Decisions và requirements ở trạng thái `Assumed` hoặc `Pending` cần được chọn tường minh. Các mục này lần lượt nằm trong Explicit Assumptions và Unresolved Questions. Ghi chú Workspace và nguồn thuộc project khác nằm ngoài projection.

Snapshot giữ category, source ID, version và nội dung đã chọn. Phiên bản nguồn dùng brief revision, requirement/decision timestamp, document version, output version hoặc digest của nguồn legacy. Dependencies giữ ID và phiên bản output đã duyệt để phát hiện thay đổi cả khi phần nội dung output không được đưa vào prompt. Nội dung người dùng được tuần tự hóa trong khối dữ liệu có delimiter. Ký tự dùng để đóng delimiter hoặc mở biến `{{` được escape. Provider nhận system instruction cố định riêng và nội dung prompt ở user message.

Ngân sách mặc định 24.000 token ước tính với phạm vi cấu hình 1.024–64.000. Ước tính dùng số byte UTF-8 của prompt và system instruction cộng phần dự phòng như Execution Pipeline. Hệ thống trả 422 trước khi lưu khi vượt ngân sách. Owner điều chỉnh phạm vi hoặc ngân sách khi cần. Lúc Execute, kiểm tra thêm context window của model gồm phần dành cho output. Lượt chạy giữ cùng snapshot với prompt và kiểm tra lại nguồn/prerequisite khi claim và ngay trước dispatch. Sprint này giữ nguyên nội dung nguồn trong snapshot. Vượt ngân sách được xử lý bằng lỗi rõ ràng, nên luồng này không phát sinh bản tóm tắt.

## Version, tác động và quyền truy cập

Migration `0009_phase_context_and_approval` thêm `context_snapshots`, `phase_prompts`, `phase_output_versions` và `phase_approvals`. Composite FK giới hạn mỗi liên kết theo project/phase. PostgreSQL chặn sửa hoặc xóa các bản ghi này. Trigger kiểm tra prompt/version cùng owner và execution nguồn đã thành công với đúng `prompt_version_id`. Execution Detail truy xuất snapshot qua liên kết bất biến của `prompt_version_id` và hiển thị đường dẫn về snapshot. Tất cả truy vấn workflow kiểm tra session/owner. RLS chỉ cấp quyền đọc cho owner. Project lưu trữ cho phép xem lịch sử.

Impact analysis đối chiếu digest của snapshot gần nhất với cùng projection ở thời điểm hiện tại. Version thay đổi hoặc mất quyền sử dụng nguồn làm phase cần review. Sau đó, service lan truyền tác động theo DAG. Trạng thái review được tính khi đọc và trong mỗi gate server để dùng chung kết quả. Prerequisite đã có phê duyệt nhưng đang cần review không còn đủ điều kiện cho downstream. Phiên bản prompt, output và approval cũ tiếp tục truy xuất theo ID. Output đã `Approved` từ Prompt 21 vẫn có thể dùng làm nguồn legacy có digest. Lượt gửi duyệt mới luôn có snapshot và version riêng.

Các ghi vào workflow dùng project lock và `expectedRevision`. Khi hai request duyệt cùng một bản, chỉ một request ghi thành công. Ghi bản output, quyết định duyệt và cập nhật trạng thái tương ứng nằm trong cùng transaction. Với API trạng thái cũ, thao tác gửi kết quả thủ công được đóng băng thành bản có snapshot trước khi chuyển `Review`. Lượt chạy có thể được retry bằng cơ chế hiện có của Execute Prompt. Orchestrator durable thuộc Prompt 23.

## API

Các đường dẫn bên dưới bắt đầu từ `/api/projects/{projectId}/phases/{phaseId}` và dùng envelope Workspace.

| Method | Path       | Payload và kết quả                                                                                                                              |
| ------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/`        | Phase, revision, blocker, lý do cần review, nguồn có thể chọn, lịch sử prompt/snapshot/output/execution                                         |
| POST   | `/prompt`  | `{ expectedRevision, selection?: { requirementIds?, decisionIds? }, budget? }` → 201, prompt version và snapshot                                |
| POST   | `/outputs` | `{ expectedRevision, phasePromptId, outputs?, executionId?, note }` → 201, output version đang chờ duyệt                                        |
| POST   | `/approve` | `{ expectedRevision, outputId, decision, note }` → 201, output version có review. `decision` là `approved`, `changes_requested` hoặc `rejected` |
| POST   | `/reopen`  | `{ expectedRevision, note }` → 200, phase `Approved` cần review chuyển về `Running` khi đủ điều kiện                                            |

Lỗi chính gồm 400 cho payload sai, 401 khi thiếu session, 404 cho tài nguyên ngoài scope hoặc execution nguồn không hợp lệ, 409 khi revision, trạng thái hoặc prerequisite thay đổi, và 422 khi prompt vượt ngân sách. Endpoint Execute Prompt giữ nguyên request contract và bổ sung `phaseContext` cho execution thuộc phase.

## Kiểm chứng

| Acceptance criteria                      | Kiểm tra                                                                                                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prompt đủ 14 mục và context theo phạm vi | Unit test kiểm tra đầy đủ các heading, loại tài liệu nháp, note, brief và output ngoài input khai báo. Integration kiểm tra ID từ project khác, budget và dữ liệu thực tế gửi vào provider giả lập.   |
| Snapshot và output bất biến              | PostgreSQL từ chối UPDATE/DELETE. Integration xác nhận snapshot cũ và các output version vẫn đọc được sau khi decision đổi.                                                                           |
| Dependency và truy xuất execution        | Integration kiểm tra gate khi tạo prompt, lúc claim và trước dispatch, liên kết execution với phiên bản và snapshot.                                                                                  |
| Duyệt, yêu cầu sửa và từ chối            | Integration kiểm tra cả ba quyết định, actor/version/time, revision conflict và chặn duyệt snapshot stale. Component test kiểm tra ghi chú, output ID và các nút review.                              |
| Impact analysis                          | Unit test kiểm tra tác động bắc cầu trong DAG và bỏ qua decision ngoài tập chọn. Integration kiểm tra đánh dấu snapshot downstream, chặn lượt chạy đang chờ và gỡ blocker sau khi duyệt upstream mới. |

`pnpm test` đạt **120/120** trong 32 files, gồm 27 test tích hợp trên ba database PostgreSQL loopback. `pnpm lint`, `pnpm typecheck`, `pnpm build` và `pnpm exec drizzle-kit generate --name phase_context_verify` đạt. Drizzle không phát sinh schema diff. Build còn cảnh báo convention `middleware` có sẵn từ baseline.

`pnpm test:e2e` đạt **3/3 Chromium smoke tests** cho route public, auth controls và API chưa đăng nhập. Luồng phase có session được kiểm chứng ở HTTP integration và component tests. Các lượt gọi provider trong integration dùng adapter giả lập. Migration cần được áp dụng vào cơ sở dữ liệu đích trước khi dùng các route mới.
