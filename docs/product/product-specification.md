# Product Specification — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Trạng thái**: Draft Specification (dựa trên Project Contract `Confirmed` và Repository Audit `2026-12-01`)
- **Tham chiếu liên quan**:
  - [personas-and-use-cases.md](file:///d:/Project/BluePromt/docs/product/personas-and-use-cases.md)
  - [mvp-scope.md](file:///d:/Project/BluePromt/docs/product/mvp-scope.md)
  - [success-metrics.md](file:///d:/Project/BluePromt/docs/product/success-metrics.md)
  - [decision-log.md](file:///d:/Project/BluePromt/docs/product/decision-log.md)
  - [current-state.md](file:///d:/Project/BluePromt/docs/project/current-state.md)

---

## 1. Mục tiêu và Phạm vi

### 1.1 Mục tiêu sản phẩm (Product Goals)
1. **Chuẩn hóa và nâng cao chất lượng prompt**: Giúp cả người dùng phổ thông (general users) lẫn người làm kỹ thuật (technical users) biến ý tưởng thô thành prompt có cấu trúc rõ ràng, kiểm tra được điểm yếu, tối ưu hóa theo tác vụ và thực thi trực tiếp trên nhiều AI provider.
2. **Kết nối ý tưởng phần mềm với chuỗi triển khai có ngữ cảnh**: Trong Development Workspace, chuyển hóa ý tưởng phần mềm thành requirements, specifications (PRD/Tech Spec), roadmap và chuỗi prompt nhất quán xuyên suốt các phase.
3. **Bảo toàn lịch sử và khả năng kiểm soát**: Mọi phiên bản prompt, lịch sử quyết định (`Confirmed` / `Assumed` / `Pending` / `Rejected`), metadata thực thi và context snapshot đều được lưu vết, không bị ghi đè tùy tiện.
4. **An toàn và độc lập nhà cung cấp**: Tách biệt business logic khỏi UI và từng AI provider; bảo vệ secrets tuyệt đối ở server; áp dụng kiểm soát quyền truy cập ở server cho mọi dữ liệu người dùng.

### 1.2 Non-Goals (Ngoài phạm vi sản phẩm ở giai đoạn hiện tại)
- **Không** thực thi mã nguồn (runtime code execution / sandboxed build-run) hoặc triển khai (deploy) ứng dụng của người dùng trong MVP V1.0.
- **Không** đóng vai trò IDE thay thế trình soạn thảo code hay Git hosting.
- **Không** xây dựng kiến trúc microservices phân tán khi chưa có ngưỡng tải đo được; hệ thống tuân thủ modular monolith.
- **Không** tự động gửi dữ liệu người dùng ra bên ngoài hoặc tự động kích hoạt hành động có tác động cao mà không có xác nhận rõ ràng của người dùng.

### 1.3 Quyết định nền tảng không thay đổi (`Confirmed`)
- **Trải nghiệm cốt lõi**: Prompt Studio + Development Workspace.
- **Prompt processing**: Vừa tạo/tối ưu prompt (`Generate Prompt`) vừa thực thi prompt (`Execute Prompt`) ngay trong ứng dụng.
- **Đối tượng người dùng**: General users và Technical users.
- **Nền tảng**: Responsive web cho desktop, tablet và mobile.
- **Chiến lược AI**: Multi-provider (OpenAI, Anthropic, Gemini qua Vercel AI SDK kết hợp adapter riêng).

---

## 2. Thuật ngữ chuẩn (Glossary)

Để tránh nhập nhằng giữa thiết kế prompt, chạy AI và chạy mã nguồn, PromptForge phân biệt dứt khoát các thuật ngữ sau:

| Thuật ngữ | Định nghĩa chính xác trong PromptForge | Không được nhầm lẫn với |
| --- | --- | --- |
| **Generate Prompt** | Quá trình hệ thống (hoặc AI hỗ trợ) phân tích input/yêu cầu của người dùng để **tạo ra hoặc viết lại nội dung prompt** có cấu trúc, biến số, ràng buộc và tiêu chí đầu ra tốt hơn. | Không phải việc gửi prompt đó đi lấy kết quả từ model đích. |
| **Execute Prompt** | Quá trình gửi một `PromptVersion` (cùng biến đầu vào, system context và tham số model) tới một **AI provider** đã chọn để nhận về **AI response** và ghi nhận `ExecutionRun` (latency, token usage, status). | Không phải việc chạy code sinh ra bởi AI. |
| **Execute Workflow** | Quá trình điều phối tuần tự hoặc theo điều kiện **chuỗi các bước tạo/thực thi prompt và kiểm tra chuyển pha** trong Development Workspace (V1.1+), có lưu context snapshot và approval gate giữa các phase. | Không phải CI/CD pipeline hay chạy shell/code trên repo của user. |
| **Code Execution** | Việc biên dịch, chạy script/ứng dụng hoặc thực thi test trên mã nguồn của người dùng trong một runtime/sandbox. **Bị loại trừ hoàn toàn khỏi MVP V1.0** (chỉ xem xét ở V1.2+ nếu có sandbox an toàn). | Không phải `Execute Prompt` hay `Execute Workflow`. |
| **Prompt** | Thực thể gốc đại diện cho một bài toán hoặc mẫu prompt của người dùng trong Library. | — |
| **PromptVersion** | Bản ghi bất biến (immutable snapshot) của nội dung prompt, cấu trúc biến, cấu hình model gợi ý và kết quả đánh giá tại một thời điểm. | — |
| **Project** | Không gian làm việc trong Development Workspace chứa brief, requirements, decisions, specifications, roadmap và các context snapshots. | — |
| **DecisionRecord** | Bản ghi một quyết định sản phẩm/kỹ thuật gắn trạng thái `Confirmed`, `Assumed`, `Pending`, hoặc `Rejected`. | — |
| **ContextSnapshot** | Ảnh chụp trạng thái ngữ cảnh (tóm tắt brief, confirmed requirements, active decisions) được đóng băng tại một mốc để truyền sang phase hoặc prompt tiếp theo. | — |
| **ExecutionRun** | Bản ghi lịch sử một lần `Execute Prompt`, gồm input snapshot, provider/model đã dùng, output text/structured result, usage metadata và trạng thái lỗi/thành công. | — |

---

## 3. Luồng nghiệp vụ tổng quan

```mermaid
flowchart LR
    U["User Input / Idea"] --> M{"Chọn trải nghiệm"}
    M -->|"Prompt Studio"| PS1["Input & Task Classification"]
    PS1 --> PS2["Analyze & Optimize (Generate Prompt)"]
    PS2 --> PS3["Evaluate & Edit -> Save PromptVersion"]
    PS3 --> PS4["Execute Prompt (Multi-Provider)"]
    PS4 --> PS5["ExecutionRun History & Export"]

    M -->|"Development Workspace"| DW1["Project Brief & Requirement Analyzer"]
    DW1 --> DW2["Suggestion / Clarification & Decision Log"]
    DW2 --> DW3["Spec Generation (PRD & Tech Spec)"]
    DW3 --> DW4["Workflow Generator (Roadmap, Phases, Phase Prompts)"]
    DW4 --> DW5["Context Manager (Snapshots) -> Send to Prompt Studio / Execute"]
```

---

## 4. Yêu cầu Chức năng (Functional Requirements)

Quy ước ưu tiên (MoSCoW): **Must** (bắt buộc cho release mục tiêu), **Should** (nên có nếu kịp tiến độ), **Could** (có giá trị bổ sung, có thể hoãn), **Won't** (ngoài phạm vi release đó).

### 4.1 User Management & User Preferences (`UM`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-UM-001` | Đăng ký, đăng nhập & quản lý phiên | Hỗ trợ xác thực người dùng qua Supabase Auth (email/password và OAuth nếu bật), duy trì phiên an toàn ở server. | Bảo vệ dữ liệu cá nhân và tách biệt ownership theo user. | Must | MVP/V1.0 | — | 1. User đăng ký/đăng nhập thành công và nhận session hợp lệ.<br>2. Route bảo vệ từ chối request chưa xác thực với HTTP `401`.<br>3. Đăng xuất hủy phiên hiện tại. |
| `FR-UM-002` | Hồ sơ & phân loại trải nghiệm người dùng | Lưu thông tin cơ bản và `experience_mode` (`general` hoặc `technical`, mặc định `general` — `Assumed`) để điều chỉnh độ chi tiết UI (ẩn/hiện tham số kỹ thuật nâng cao như temperature, JSON schema, system prompt raw). | Đáp ứng đồng thời general users và technical users mà không gây quá tải nhận thức. | Must | MVP/V1.0 | `FR-UM-001` | 1. User chọn/đổi được chế độ hiển thị trong Preferences.<br>2. Chế độ `general` hiển thị ngôn ngữ dễ hiểu và cấu hình mặc định an toàn; `technical` mở đầy đủ điều khiển nâng cao. |
| `FR-UM-003` | Quản lý tùy chọn mặc định AI & Export | Lưu preferences: provider/model ưa thích mặc định, ngôn ngữ output mặc định (`vi`/`en`), định dạng export mặc định (`markdown`/`json`). | Giảm thao tác lặp lại khi tạo và chạy prompt. | Should | MVP/V1.0 | `FR-UM-001` | 1. Thay đổi preferences được lưu vào DB theo `user_id`.<br>2. Phiên làm việc mới trong Prompt Studio tự nạp giá trị mặc định này. |
| `FR-UM-004` | Kiểm soát quyền sở hữu ở Server | Mọi thao tác đọc/ghi/xóa trên `Prompt`, `PromptVersion`, `ExecutionRun`, `Project`, `DecisionRecord` đều phải kiểm tra `user_id` tại server layer trước khi truy vấn/cập nhật, kết hợp RLS ở PostgreSQL. | Tuân thủ nguyên tắc bảo mật: RLS là lớp bổ sung, không thay thế authorization ở server. | Must | MVP/V1.0 | `FR-UM-001` | 1. User A không thể đọc/sửa/xóa tài nguyên của User B (trả `403` hoặc `404`).<br>2. Có automated authorization tests kiểm chứng cross-user access bị chặn. |

### 4.2 Prompt Studio (`PS`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-PS-001` | Nhập liệu & phân loại tác vụ | Cho phép nhập raw prompt hoặc mô tả nhu cầu, chọn hoặc tự động phân loại `task_type` (ví dụ: `writing`, `coding`, `analysis`, `extraction`, `planning`, `general`). | Phân loại tác vụ giúp áp dụng đúng tiêu chí phân tích và chiến lược tối ưu. | Must | MVP/V1.0 | `FR-UM-001` | 1. User nhập được raw text + chọn `task_type` hoặc dùng auto-classify.<br>2. Input rỗng hoặc vượt giới hạn độ dài bị từ chối với thông báo rõ ràng. |
| `FR-PS-002` | Phân tích prompt (Prompt Analysis) | Chấm điểm và chỉ ra điểm yếu của prompt theo các trục: độ rõ mục tiêu, ngữ cảnh, ràng buộc, định dạng đầu ra, edge cases và rủi ro mơ hồ. | Giúp user hiểu *tại sao* prompt yếu trước khi sửa. | Must | MVP/V1.0 | `FR-PS-001`, `FR-AP-004` | 1. Trả về báo cáo phân tích có cấu trúc (validated bằng Zod): danh sách issues + mức độ + gợi ý cải thiện.<br>2. Không tự ý ghi đè nội dung prompt gốc khi user chưa đồng ý. |
| `FR-PS-003` | Tối ưu hóa prompt (Generate Prompt) | Sinh ra phiên bản prompt tối ưu (hỗ trợ cấu trúc Role/Context/Task/Constraints/Output Format và biến `{{variable}}`), kèm giải thích ngắn các thay đổi. | Hiện thực hóa năng lực `Generate Prompt` cốt lõi cho cả 2 nhóm đối tượng. | Must | MVP/V1.0 | `FR-PS-002` | 1. Sinh ra prompt mới rõ ràng, giữ đúng ý định ban đầu.<br>2. User xem được diff hoặc so sánh trước/sau và chọn "Apply" hoặc "Save as New Version". |
| `FR-PS-004` | Đánh giá chất lượng prompt (Evaluation) | Đánh giá prompt theo rubric chuẩn hóa (Clarity, Specificity, Context Completeness, Testability/Safety) trả điểm và nhận xét cụ thể. | Cung cấp thước đo định lượng tương đối khi lặp (iterate) nhiều phiên bản. | Should | MVP/V1.0 | `FR-PS-001`, `FR-AP-004` | 1. Hiển thị điểm từng tiêu chí và tổng điểm.<br>2. Kết quả evaluation được gắn với `PromptVersion` cụ thể. |
| `FR-PS-005` | Chỉnh sửa & quản lý biến (Prompt Editor) | Trình soạn thảo hỗ trợ chỉnh sửa trực tiếp prompt, phát hiện biến dạng `{{var_name}}` và sinh form nhập giá trị biến khi chạy thử. | Cho phép tái sử dụng prompt như một template linh hoạt. | Must | MVP/V1.0 | `FR-PS-001` | 1. Khi prompt chứa `{{topic}}`, UI tự nhận diện biến `topic` để user điền giá trị.<br>2. Responsive trên desktop, tablet và mobile. |
| `FR-PS-006` | Quản lý phiên bản bất biến (Versioning) | Mỗi lần lưu thay đổi tạo một `PromptVersion` mới tăng dần (`v1`, `v2`, ...), giữ nguyên các phiên bản cũ, hỗ trợ xem lịch sử và khôi phục (restore thành version mới). | Tuân thủ nguyên tắc bảo toàn lịch sử; không ghi đè mất dấu. | Must | MVP/V1.0 | `FR-UM-004`, `FR-PS-005` | 1. Lưu chỉnh sửa không ghi đè version cũ.<br>2. User xem lại được nội dung và metadata của mọi version trước đó.<br>3. Restore tạo một version mới sao chép từ version cũ. |
| `FR-PS-007` | Thư viện prompt (Prompt Library) | Lưu trữ, tìm kiếm, lọc theo tag/`task_type`/trạng thái và xóa mềm (archive) các prompt của người dùng. | Biến Prompt Studio thành công cụ làm việc dài hạn thay vì dùng một lần. | Must | MVP/V1.0 | `FR-UM-004`, `FR-PS-006` | 1. User tìm kiếm theo từ khóa tiêu đề/nội dung và lọc theo `task_type`.<br>2. Chỉ hiển thị prompt thuộc quyền sở hữu của user hiện tại. |
| `FR-PS-008` | Thực thi prompt (Execute Prompt) | Thực thi `PromptVersion` hiện tại (đã thay thế biến an toàn) trên provider/model đã chọn, hiển thị kết quả (hỗ trợ streaming nếu provider hỗ trợ) và lưu `ExecutionRun`. | Hiện thực hóa quyết định `Confirmed`: vừa generate vừa execute trong ứng dụng. | Must | MVP/V1.0 | `FR-PS-005`, `FR-AP-004` | 1. User chọn provider/model, điền biến và nhấn Execute.<br>2. Kết quả trả về hiển thị rõ ràng, lưu `ExecutionRun` gồm `prompt_version_id`, `provider`, `model`, `usage`, `status`.<br>3. Nội dung user/biến được cô lập khỏi system prompt điều khiển của hệ thống. |
| `FR-PS-009` | Xuất dữ liệu (Export) | Export prompt (hoặc kèm phiên bản/kết quả chạy gần nhất) ra định dạng Markdown hoặc JSON chuẩn hóa. | Giúp người dùng mang prompt sang công cụ khác hoặc tài liệu hóa. | Should | MVP/V1.0 | `FR-PS-006` | 1. Export tải xuống hoặc copy được file `.md` / `.json` hợp lệ.<br>2. Không chứa secret hay dữ liệu nội bộ server. |

### 4.3 Requirement Analyzer (`RA`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-RA-001` | Trích xuất yêu cầu từ ý tưởng (Extraction) | Từ mô tả ý tưởng phần mềm dạng tự do, trích xuất danh sách yêu cầu sơ bộ (mục tiêu, đối tượng dùng, tính năng chính, ràng buộc). | Là điểm khởi đầu của Development Workspace. | Must | MVP/V1.0 | `FR-PP-001`, `FR-AP-004` | 1. Input ý tưởng được trích xuất thành các item có cấu trúc (validated bằng Zod).<br>2. User có thể chỉnh sửa hoặc loại bỏ item trích xuất sai. |
| `FR-RA-002` | Phát hiện điểm mơ hồ (Ambiguity Detection) | Xác định các câu/yêu cầu thiếu định lượng, dùng từ đa nghĩa hoặc chưa rõ hành vi hệ thống. | Giảm lỗi thiết kế sớm trước khi sinh spec và prompt. | Must | MVP/V1.0 | `FR-RA-001` | 1. Liệt kê rõ đoạn mơ hồ và lý do mơ hồ.<br>2. Gắn liên kết tới mục cần làm rõ. |
| `FR-RA-003` | Phát hiện thông tin còn thiếu (Missing Info) | Kiểm tra các khía cạnh thường thiếu (auth, vai trò người dùng, dữ liệu lưu trữ, xử lý lỗi, nền tảng) và báo thiếu sót. | Giúp người dùng phổ thông không bỏ sót phần quan trọng của sản phẩm. | Must | MVP/V1.0 | `FR-RA-001` | 1. Chỉ ra tối thiểu các nhóm thông tin thiếu liên quan đến loại dự án.<br>2. Cho phép chuyển thành câu hỏi làm rõ (`FR-SC-001`). |
| `FR-RA-004` | Phát hiện xung đột yêu cầu (Conflict Detection) | Phát hiện mâu thuẫn logic giữa các yêu cầu (ví dụ: vừa yêu cầu offline-only vừa yêu cầu realtime multi-user sync). | Ngăn đặc tả tự mâu thuẫn trước khi chuyển sang phase tạo spec. | Should | V1.1 | `FR-RA-001` | 1. Chỉ rõ 2+ yêu cầu xung đột và bản chất xung đột.<br>2. Đề xuất hướng giải quyết để user chọn. |

### 4.4 Suggestion / Clarification (`SC`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-SC-001` | Sinh câu hỏi làm rõ & đề xuất mặc định | Dựa trên kết quả `RA`, sinh danh sách câu hỏi làm rõ có thứ tự ưu tiên, kèm lựa chọn đề xuất hợp lý. | Giúp user trả lời nhanh thay vì phải tự nghĩ từ đầu. | Must | MVP/V1.0 | `FR-RA-002`, `FR-RA-003` | 1. Mỗi câu hỏi hiển thị lý do cần hỏi và các gợi ý trả lời.<br>2. Câu hỏi mới khởi tạo ở trạng thái `Pending`. |
| `FR-SC-002` | Trả lời & xác nhận quyết định | User trả lời câu hỏi, bỏ qua (dùng đề xuất mặc định gắn `Assumed`), hoặc xác nhận dứt khoát (`Confirmed`), hoặc loại bỏ (`Rejected`). | Đồng bộ trực tiếp với quy ước trạng thái quyết định của dự án. | Must | MVP/V1.0 | `FR-SC-001`, `FR-PP-004` | 1. Câu trả lời được lưu vào `DecisionRecord` với đúng trạng thái.<br>2. Hệ thống không tự đổi `Assumed`/`Pending` thành `Confirmed`. |

### 4.5 Project Planner (`PP`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-PP-001` | Quản lý Project & Project Brief | Tạo, xem, cập nhật Project (tên, mô tả, mục tiêu, ràng buộc, trạng thái) và Project Brief. | Tạo đơn vị tổ chức trung tâm cho Development Workspace. | Must | MVP/V1.0 | `FR-UM-004` | 1. User tạo được project mới và lưu brief.<br>2. Project thuộc quyền sở hữu của user tạo ra. |
| `FR-PP-002` | Quản lý Requirements & Features | Tổ chức danh sách requirements và features theo nhóm/ưu tiên, cho phép thêm/sửa/gắn liên kết với `DecisionRecord`. | Làm đầu vào có cấu trúc cho Spec Generation và Workflow Generator. | Must | MVP/V1.0 | `FR-PP-001`, `FR-RA-001` | 1. Requirements có ID ổn định trong project, trạng thái và độ ưu tiên.<br>2. Thay đổi requirement được ghi nhận timestamp/lịch sử. |
| `FR-PP-003` | Quản lý Project Documents (Artifacts) | Lưu trữ và xem các tài liệu sinh ra trong project (Brief, PRD, Tech Spec, Roadmap) với phiên bản hóa cơ bản. | Giữ một nguồn sự thật duy nhất ngay trong workspace. | Should | V1.1 | `FR-PP-001`, `FR-SG-001` | 1. Tài liệu sinh ra được lưu thành `ProjectDocument` có version.<br>2. Hỗ trợ export Markdown. |
| `FR-PP-004` | Quản lý Decision Log | Bảng theo dõi mọi quyết định của project với 4 trạng thái (`Confirmed`, `Assumed`, `Pending`, `Rejected`), lý do và tác động. | Đảm bảo tính minh bạch và tránh sai lệch ngữ cảnh qua các phase. | Must | MVP/V1.0 | `FR-PP-001` | 1. Lọc được quyết định theo trạng thái.<br>2. Mọi chuyển trạng thái đều ghi nhận thời điểm và tác nhân (user). |

### 4.6 Specification Generation (`SG`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-SG-001` | Sinh PRD có cấu trúc | Tổng hợp Brief, Requirements và Decisions để sinh bản nháp PRD (mục tiêu, phạm vi, user stories, yêu cầu chức năng, non-goals, open questions). | Biến ý tưởng đã làm rõ thành tài liệu sản phẩm chuẩn mực. | Should | MVP/V1.0 | `FR-PP-002`, `FR-PP-004`, `FR-CM-001` | 1. PRD phản ánh đúng các quyết định `Confirmed` và đánh dấu rõ mục `Assumed`/`Pending`.<br>2. User chỉnh sửa và export PRD dạng Markdown. |
| `FR-SG-002` | Sinh Technical Specification | Từ PRD và lựa chọn kiến trúc/ràng buộc, sinh đặc tả kỹ thuật (kiến trúc module, data model sơ bộ, API boundaries, rủi ro bảo mật). | Hỗ trợ technical users và cầu nối sang bước chia phase triển khai. | Should | V1.1 | `FR-SG-001` | 1. Tech Spec tham chiếu đúng tên thực thể và ràng buộc từ PRD.<br>2. Không tự khẳng định thư viện/API ngoài dữ liệu đã xác nhận mà không gắn cảnh báo cần kiểm chứng. |

### 4.7 Workflow Generator (`WG`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-WG-001` | Sinh Roadmap & Phases | Chia nhỏ dự án thành các phase triển khai hợp lý (ví dụ: Foundation, Core Domain, UI, QA) kèm mục tiêu và điều kiện hoàn thành (DoD) từng phase. | Giúp xây dựng phần mềm theo từng bước kiểm soát được. | Must | V1.1 | `FR-SG-001` | 1. Mỗi phase có tên, mục tiêu, đầu vào, đầu ra và DoD.<br>2. User sắp xếp hoặc điều chỉnh phạm vi phase được. |
| `FR-WG-002` | Biểu đồ phụ thuộc (Dependency Graph) | Xác định và hiển thị quan hệ phụ thuộc giữa các phase/task để tránh thực hiện sai thứ tự. | Đảm bảo các task nền tảng hoàn tất trước task phụ thuộc. | Should | V1.1 | `FR-WG-001` | 1. Phát hiện và không cho phép chu trình phụ thuộc (circular dependency).<br>2. Hiển thị trạng thái sẵn sàng/bị chặn của phase. |
| `FR-WG-003` | Sinh chuỗi Prompt theo Phase | Với mỗi phase/task, sinh prompt triển khai hoàn chỉnh đã nhúng ngữ cảnh từ `ContextSnapshot` và cho phép mở trực tiếp trong Prompt Studio để chỉnh/chạy. | Kết nối trực tiếp Development Workspace với Prompt Studio. | Must | V1.1 | `FR-WG-001`, `FR-CM-002` | 1. Mỗi phase prompt chứa đủ goal, context, constraints và DoD.<br>2. Có nút gửi sang Prompt Studio dưới dạng bản nháp mới. |
| `FR-WG-004` | Cổng phê duyệt (Phase Approvals) | Yêu cầu người dùng duyệt (approve) kết quả hoặc artifact của phase hiện tại trước khi khóa snapshot chuyển sang phase kế tiếp. | Đảm bảo con người kiểm soát chất lượng giữa các phase (`Execute Workflow` an toàn). | Must | V1.1 | `FR-WG-001`, `FR-PP-003` | 1. Phase chưa approve không tự động đóng băng snapshot sang phase sau.<br>2. Ghi nhận lịch sử approve/reject kèm ghi chú của user. |

### 4.8 Context Manager (`CM`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-CM-001` | Quản lý Project Context & Decision History | Duy trì ngữ cảnh tổng hợp hiện hành của project (tóm tắt mục tiêu, ràng buộc, danh sách `Confirmed`/`Assumed` decisions). | Tránh trôi ngữ cảnh khi dự án kéo dài qua nhiều lượt tương tác AI. | Must | MVP/V1.0 | `FR-PP-001`, `FR-PP-004` | 1. Mọi lời gọi AI trong workspace đều nhận cùng một nguồn `ProjectContext` nhất quán.<br>2. Nội dung project do user nhập được gắn nhãn dữ liệu đầu vào (untrusted data), không ghi đè system instructions. |
| `FR-CM-002` | Đóng băng Context Snapshots | Tạo bản chụp bất biến (`ContextSnapshot`) tại các mốc quan trọng (sau clarification, sau khi duyệt spec, hoặc trước khi chạy phase). | Bảo toàn lịch sử; có thể tái lập chính xác ngữ cảnh đã dùng cho một prompt/phase cũ. | Must | V1.1 | `FR-CM-001` | 1. Snapshot đã tạo không thể bị sửa đổi nội dung.<br>2. Có thể xem diff hoặc nội dung snapshot gắn với từng phase/execution. |
| `FR-CM-003` | Execution Context Assembly | Tự động lắp ghép ngữ cảnh tối ưu (system instructions + context snapshot + phase prompt + biến) vừa trong giới hạn token của model được chọn. | Đảm bảo prompt chạy ổn định, không bị tràn context window một cách âm thầm. | Should | V1.1 | `FR-CM-002`, `FR-AP-002` | 1. Tính/ước lượng dung lượng context trước khi gửi.<br>2. Cảnh báo rõ khi ngữ cảnh vượt ngưỡng an toàn của model. |

### 4.9 AI Provider Manager (`AP`)

| ID | Tên yêu cầu | Mô tả chi tiết | Rationale | Priority | Release | Dependencies | Acceptance Criteria |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FR-AP-001` | Registry các AI Provider & Model | Quản lý danh sách provider được hỗ trợ (OpenAI, Anthropic, Gemini) và catalog model chuẩn hóa qua adapter interface độc lập với domain/UI. | Thực hiện kiến trúc multi-provider dễ mở rộng và thay thế. | Must | MVP/V1.0 | — | 1. Domain layer chỉ gọi qua `AIProviderPort` chung, không phụ thuộc SDK cụ thể của từng hãng.<br>2. Mỗi model có metadata chuẩn: `provider`, `model_id`, `capabilities`, `max_context_tokens`. |
| `FR-AP-002` | Khai báo Capabilities & Routing | Mô tả năng lực từng model (streaming, structured JSON output, reasoning, max tokens) để UI và backend kiểm tra tính tương thích trước khi chạy. | Ngăn lỗi runtime khi chọn model không hỗ trợ tính năng yêu cầu. | Must | MVP/V1.0 | `FR-AP-001` | 1. Nếu tác vụ yêu cầu structured output mà model không hỗ trợ, hệ thống cảnh báo hoặc chọn fallback hợp lệ theo cấu hình. |
| `FR-AP-003` | Quản lý API Keys ở Server & Usage Controls | Lưu API keys của hệ thống hoàn toàn ở server/secret manager; theo dõi token usage, số lượt chạy theo user và áp dụng rate limit/quota bảo vệ chi phí. | Tuân thủ nguyên tắc bảo mật secrets và kiểm soát chi phí vận hành MVP. | Must | MVP/V1.0 | `FR-UM-001` | 1. Không có API key nào xuất hiện trong client bundle, network response hoặc log.<br>2. Vượt quota/rate limit trả về lỗi `429` thân thiện kèm hướng dẫn. |
| `FR-AP-004` | Thực thi chuẩn hóa & Error Handling | Chuẩn hóa request/response, timeout, retry an toàn (cho lỗi tạm thời) và ánh xạ lỗi từ các provider (auth, rate limit, context length, network, invalid output) sang mã lỗi nội bộ thống nhất. | Đảm bảo trải nghiệm nhất quán bất kể user chọn OpenAI, Anthropic hay Gemini. | Must | MVP/V1.0 | `FR-AP-001`, `FR-AP-003` | 1. Lỗi từ mọi provider được chuẩn hóa thành `NormalizedAIError` (`code`, `user_message`, `retryable`).<br>2. Lỗi provider không làm mất nội dung prompt user đang soạn. |

---

## 5. Dữ liệu Logic & Bảo toàn Lịch sử

Các thực thể dữ liệu cốt lõi (tên bảng/field dùng tiếng Anh theo quy ước):

- `user_profiles`: `id`, `email`, `display_name`, `experience_mode` (`general` | `technical`), `default_provider`, `default_model`, `default_locale`, `created_at`, `updated_at`.
- `prompts`: `id`, `user_id`, `title`, `description`, `task_type`, `tags`, `current_version_id`, `archived_at`, `created_at`, `updated_at`.
- `prompt_versions` *(bất biến)*: `id`, `prompt_id`, `version_number`, `content`, `system_prompt`, `variables_schema`, `analysis_result`, `evaluation_score`, `source_type` (`manual` | `generated` | `restored` | `workspace`), `created_at`.
- `execution_runs` *(bất biến)*: `id`, `user_id`, `prompt_version_id`, `context_snapshot_id`, `provider`, `model`, `input_variables`, `output_text`, `status` (`pending` | `succeeded` | `failed`), `error_code`, `input_tokens`, `output_tokens`, `latency_ms`, `created_at`.
- `projects`: `id`, `user_id`, `name`, `brief`, `status`, `created_at`, `updated_at`.
- `project_requirements`: `id`, `project_id`, `code`, `title`, `description`, `priority`, `status`, `created_at`, `updated_at`.
- `decision_records`: `id`, `project_id`, `topic`, `question`, `answer`, `status` (`Confirmed` | `Assumed` | `Pending` | `Rejected`), `rationale`, `impact`, `updated_at`.
- `context_snapshots` *(bất biến)*: `id`, `project_id`, `label`, `summary_payload`, `decision_ids`, `created_at`.
- `project_documents` *(V1.1 cho versioning đầy đủ)*: `id`, `project_id`, `doc_type` (`prd` | `tech_spec` | `roadmap`), `version_number`, `content_md`, `created_at`.
- `workflow_phases` *(V1.1)*: `id`, `project_id`, `phase_order`, `title`, `goal`, `dependencies`, `dod_criteria`, `approval_status`, `generated_prompt`.

---

## 6. Business Rules & Security Constraints

1. **Ownership & Authorization**: Mọi query/mutation đều bắt buộc truyền `authenticated_user_id` từ session đã xác thực ở server; RLS trên Supabase đóng vai trò phòng thủ chiều sâu.
2. **Untrusted Data Isolation**: Nội dung prompt do user nhập, Project Brief, tài liệu đính kèm và output trả về từ AI đều là untrusted data. Khi gọi AI để phân tích/tối ưu/sinh spec, dữ liệu này phải được đặt trong vùng dữ liệu người dùng (user message / delimited data block), không được phép ghi đè system instruction hoặc tự kích hoạt tool/hành động ngoài phạm vi.
3. **Immutability of History**: `prompt_versions`, `execution_runs`, và `context_snapshots` không hỗ trợ `UPDATE` nội dung cốt lõi sau khi tạo; sửa đổi tạo bản ghi mới.
4. **Decision Integrity**: Hệ thống không được phép tự động đổi `DecisionRecord.status` từ `Assumed` hoặc `Pending` sang `Confirmed`. Chỉ hành động xác nhận tường minh của user mới tạo trạng thái `Confirmed`.
5. **No Code Execution / No Auto-Deploy in MVP**: Hệ thống chỉ sinh và thực thi prompt với AI provider; tuyệt đối không chạy code do AI sinh ra trên hạ tầng server hoặc kích hoạt deploy sang dịch vụ ngoài.

---

## 7. Error Cases chính

| Mã lỗi / Tình huống | Nguyên nhân | Hành vi hệ thống mong muốn |
| --- | --- | --- |
| `AUTH_REQUIRED` (`401`) | Phiên đăng nhập hết hạn hoặc chưa đăng nhập | Chặn request ở server, chuyển hướng hoặc hiển thị modal đăng nhập mà không làm mất draft trên client nếu có thể giữ tạm trong state/local. |
| `FORBIDDEN_RESOURCE` (`403`/`404`) | User truy cập prompt/project của user khác | Từ chối thao tác, log cảnh báo bảo mật ở server (không lộ thông tin tài nguyên tồn tại hay không). |
| `VALIDATION_ERROR` (`400`) | Input vượt giới hạn, thiếu biến bắt buộc, payload sai schema Zod | Trả lỗi chi tiết theo từng field để UI hiển thị ngay cạnh input. |
| `PROVIDER_RATE_LIMIT` / `QUOTA_EXCEEDED` (`429`) | Quá giới hạn lượt chạy của user hoặc rate limit từ AI provider | Trả thông báo thân thiện, gợi ý thử lại sau hoặc chuyển sang provider/model khác khả dụng. |
| `PROVIDER_UNAVAILABLE` / `TIMEOUT` (`502`/`504`) | Provider gặp sự cố hoặc quá thời gian phản hồi | Ghi nhận `execution_runs` với `status = failed` và `error_code`; giữ nguyên prompt version để user chạy lại hoặc đổi provider. |
| `INVALID_AI_STRUCTURED_OUTPUT` (`502`) | Model trả JSON không khớp schema Zod (ví dụ khi phân tích prompt hoặc trích xuất requirement) | Thực hiện retry có giới hạn nếu cấu hình cho phép; nếu vẫn lỗi, báo rõ không phân tích được và không lưu dữ liệu hỏng vào DB. |

---

## 8. Open Questions liên quan

Các câu hỏi mở cấp dự án và sản phẩm đang được theo dõi tại một nguồn duy nhất: [open-questions.md](file:///d:/Project/BluePromt/docs/project/open-questions.md) (`OQ-001` đến `OQ-007`). Các điểm chưa chốt đã có đề xuất mặc định gắn nhãn `Assumed` được ghi nhận trong [decision-log.md](file:///d:/Project/BluePromt/docs/product/decision-log.md).
