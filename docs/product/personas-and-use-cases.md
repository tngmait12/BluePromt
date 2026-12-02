# Personas, Use Cases & User Journeys — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu liên quan**:
  - [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md)
  - [mvp-scope.md](file:///d:/Project/BluePromt/docs/product/mvp-scope.md)

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Xác định rõ chân dung người dùng cho cả hai nhóm đối tượng mục tiêu (`Confirmed`: **General Users** và **Technical Users**), các trường hợp sử dụng (Use Cases) trọng tâm và hành trình người dùng (User Journeys) xuyên suốt Prompt Studio và Development Workspace.

### Phạm vi
Bao gồm personas, use cases (`UC-01` đến `UC-08`) và user journeys cho MVP V1.0 và mở rộng V1.1.

---

## 2. User Personas

### Nhóm 1: General Users (Người dùng phổ thông / Nghiệp vụ)

#### Persona A — Minh (Non-technical Founder / Product Owner)
- **Vai trò**: Người sáng lập startup giai đoạn đầu hoặc Product Owner không viết code trực tiếp.
- **Mức độ kỹ thuật**: Thấp–Trung bình (quen dùng công cụ văn phòng và ChatGPT/Gemini cơ bản, không rành về `temperature`, JSON schema hay system prompt).
- **Nỗi đau (Pain Points)**:
  - Viết ý tưởng sản phẩm cho AI nhưng kết quả chung chung, thiếu nhất quán.
  - Khi muốn xây dựng app, không biết cần chuẩn bị những yêu cầu gì để đưa cho đội kỹ thuật hoặc công cụ AI coding.
  - Mất dấu các phiên bản prompt hay đã từng dùng trước đó.
- **Nhu cầu chính với PromptForge**:
  - Chế độ giao diện đơn giản (`general` mode), tự động chỉ ra chỗ mơ hồ trong yêu cầu và gợi ý câu hỏi trả lời nhanh.
  - Tạo được prompt tốt và chạy thử ngay để kiểm chứng kết quả.

#### Persona B — Linh (Business Analyst / Content & Operations Specialist)
- **Vai trò**: Chuyên viên phân tích nghiệp vụ hoặc vận hành nội dung thường xuyên xử lý tài liệu, tóm tắt, phân loại dữ liệu.
- **Mức độ kỹ thuật**: Trung bình (hiểu cấu trúc đầu vào/đầu ra, cần tái sử dụng mẫu prompt có biến số).
- **Nỗi đau (Pain Points)**:
  - Phải copy-paste lặp lại nhiều prompt dài giữa các ghi chú rời rạc.
  - Không so sánh được kết quả giữa các model AI khác nhau (OpenAI vs Anthropic vs Gemini) trên cùng một prompt.
- **Nhu cầu chính với PromptForge**:
  - Thư viện prompt có biến `{{variable}}`, lưu lịch sử phiên bản và chạy thử đa provider trong một màn hình.

---

### Nhóm 2: Technical Users (Người làm kỹ thuật)

#### Persona C — Hùng (Senior Full-stack / AI Engineer)
- **Vai trò**: Kỹ sư phần mềm xây dựng tính năng AI hoặc tự động hóa quy trình bằng LLM.
- **Mức độ kỹ thuật**: Cao (quan tâm system prompt, structured output, token usage, latency, edge cases, version diff).
- **Nỗi đau (Pain Points)**:
  - Khó theo dõi prompt nào đã chạy ra output nào khi thử nghiệm nhiều model.
  - Cần đánh giá prompt có hệ thống (clarity, constraints, safety) và export ra Markdown/JSON để đưa vào tài liệu kỹ thuật hoặc codebase.
- **Nhu cầu chính với PromptForge**:
  - Chế độ `technical` mode với đầy đủ tham số, lịch sử `PromptVersion` bất biến, `ExecutionRun` lưu usage/latency và export sạch.

#### Persona D — Thảo (Tech Lead / Solo SaaS Builder)
- **Vai trò**: Tech Lead hoặc lập trình viên độc lập thiết kế hệ thống mới từ đầu.
- **Mức độ kỹ thuật**: Cao (quen làm việc theo spec, ADR, chia phase triển khai).
- **Nỗi đau (Pain Points)**:
  - Dùng AI sinh code trực tiếp từ prompt ngắn thường bị sai kiến trúc, thiếu ràng buộc bảo mật hoặc quên quyết định đã chốt ở bước trước.
- **Nhu cầu chính với PromptForge**:
  - Development Workspace có Requirement Analyzer, Decision Log (`Confirmed`/`Assumed`/`Pending`/`Rejected`), PRD/Tech Spec và chuỗi prompt theo phase gắn với `ContextSnapshot` (V1.1).

---

## 3. Use Cases cốt lõi

| ID | Tên Use Case | Tác nhân chính | Tiền điều kiện | Luồng chính (Main Flow) | Hậu điều kiện | Liên kết FR |
| --- | --- | --- | --- | --- | --- | --- |
| `UC-01` | Phân tích & tối ưu prompt từ ý tưởng thô | Minh, Linh, Hùng | Đã đăng nhập (`FR-UM-001`) | 1. Nhập raw prompt và chọn/auto-classify `task_type`.<br>2. Chạy **Analyze**: xem danh sách điểm yếu.<br>3. Chạy **Optimize (Generate Prompt)**: nhận bản prompt có cấu trúc + biến `{{}}`.<br>4. Chỉnh sửa nếu cần và lưu thành `PromptVersion` mới. | Có `Prompt` trong Library và `PromptVersion` v1/v2 bất biến. | `FR-PS-001`, `FR-PS-002`, `FR-PS-003`, `FR-PS-005`, `FR-PS-006` |
| `UC-02` | Thực thi prompt đa provider & so sánh kết quả | Linh, Hùng | Có `PromptVersion` hợp lệ | 1. Điền giá trị cho các biến `{{variable}}`.<br>2. Chọn provider & model (OpenAI / Anthropic / Gemini).<br>3. Nhấn **Execute Prompt**.<br>4. Xem output và metadata (tokens, latency); lặp lại với model khác nếu muốn. | Mỗi lần chạy tạo một `ExecutionRun` bất biến gắn với `PromptVersion`. | `FR-PS-005`, `FR-PS-008`, `FR-AP-001`, `FR-AP-004` |
| `UC-03` | Quản lý phiên bản, khôi phục & export | Hùng, Linh | Có `Prompt` với >= 2 versions | 1. Mở lịch sử phiên bản của prompt.<br>2. Xem nội dung version cũ và điểm evaluation.<br>3. Chọn **Restore** (tạo version mới từ bản cũ) hoặc **Export** (`.md`/`.json`). | Lịch sử cũ vẫn nguyên vẹn; có file export hợp lệ. | `FR-PS-004`, `FR-PS-006`, `FR-PS-007`, `FR-PS-009` |
| `UC-04` | Chuyển đổi trải nghiệm General / Technical | Minh, Hùng | Đã đăng nhập | 1. Mở User Preferences.<br>2. Chọn `experience_mode` (`general` hoặc `technical`) và provider mặc định.<br>3. Lưu thay đổi. | UI Prompt Studio tự điều chỉnh mức độ hiển thị tham số kỹ thuật. | `FR-UM-002`, `FR-UM-003` |
| `UC-05` | Phân tích ý tưởng phần mềm & làm rõ yêu cầu | Minh, Thảo | Đã tạo Project (`FR-PP-001`) | 1. Nhập Project Brief.<br>2. Chạy **Requirement Analyzer** để trích xuất requirements, điểm mơ hồ và thông tin thiếu.<br>3. Trả lời các câu hỏi `Pending` trong Clarification.<br>4. Đánh dấu `Confirmed` hoặc giữ đề xuất mặc định ở trạng thái `Assumed`. | Requirements và `DecisionRecord` được lưu và liên kết với Project Context. | `FR-RA-001`..`003`, `FR-SC-001`, `FR-SC-002`, `FR-PP-004` |
| `UC-06` | Sinh PRD nháp từ ngữ cảnh đã chốt | Minh, Thảo | Đã có Requirements & Decisions | 1. Kích hoạt **Generate PRD** từ Project Planner.<br>2. Hệ thống nạp `ProjectContext` (chỉ rõ mục `Confirmed` vs `Assumed`/`Pending`).<br>3. User rà soát, chỉnh sửa trực tiếp và export Markdown. | Bản nháp PRD được lưu trong project. | `FR-SG-001`, `FR-CM-001` |
| `UC-07` | Sinh Roadmap nhiều phase & chuỗi prompt theo phase *(V1.1)* | Thảo | Đã có PRD / Tech Spec | 1. Kích hoạt **Workflow Generator**.<br>2. Rà soát các phase và dependency graph.<br>3. Đóng băng `ContextSnapshot` và sinh prompt cho Phase 1.<br>4. Gửi prompt Phase 1 sang Prompt Studio để chỉnh/chạy thử.<br>5. Approve Phase 1 để mở khóa Phase 2. | Lịch sử snapshot và approval được bảo toàn giữa các phase. | `FR-WG-001`..`004`, `FR-CM-002` |
| `UC-08` | Xử lý lỗi AI provider hoặc vượt quota | Mọi user | Đang thực hiện Analyze/Optimize/Execute | 1. Provider trả lỗi timeout, rate limit hoặc invalid output.<br>2. Hệ thống hiển thị `NormalizedAIError` rõ ràng, giữ nguyên nội dung đang soạn.<br>3. User đổi sang provider dự phòng hoặc thử lại. | Không mất dữ liệu draft; lỗi được ghi vào `ExecutionRun` (nếu là Execute). | `FR-AP-003`, `FR-AP-004` |

---

## 4. User Journeys

### Journey 1: Prompt Studio — Từ ý tưởng thô đến prompt thực thi được (MVP V1.0)

```mermaid
flowchart TD
    A["1. Đăng nhập & vào Prompt Studio"] --> B["2. Nhập ý tưởng prompt thô + chọn/auto-detect task_type"]
    B --> C["3. Nhấn Analyze -> Xem điểm yếu & gợi ý"]
    C --> D["4. Nhấn Optimize (Generate Prompt) -> Nhận prompt có biến {{}}"]
    D --> E["5. Chỉnh sửa trong Editor & Save PromptVersion"]
    E --> F["6. Điền giá trị biến & chọn Provider/Model"]
    F --> G["7. Nhấn Execute Prompt -> Xem AI Response & Usage"]
    G --> H{"Kết quả đạt?"}
    H -->|"Chưa"| E
    H -->|"Đạt"| I["8. Lưu vào Library / Export .md hoặc .json"]
```

### Journey 2: Development Workspace — Từ ý tưởng phần mềm đến Spec & Phase Prompts (MVP V1.0 -> V1.1)

```mermaid
flowchart TD
    W1["1. Tạo Project & nhập Project Brief"] --> W2["2. Chạy Requirement Analyzer (Extract, Ambiguity, Missing Info)"]
    W2 --> W3["3. Trả lời Clarification -> Ghi Decision Log (Confirmed / Assumed / Rejected)"]
    W3 --> W4["4. Sinh & rà soát PRD (MVP V1.0)"]
    W4 --> W5["5. Sinh Tech Spec & Roadmap nhiều Phase (V1.1)"]
    W5 --> W6["6. Đóng băng ContextSnapshot & sinh Phase Prompt (V1.1)"]
    W6 --> W7["7. Mở Phase Prompt trong Prompt Studio -> Execute Prompt"]
    W7 --> W8["8. Review & Approve Phase -> Mở khóa Phase tiếp theo (V1.1)"]
```
