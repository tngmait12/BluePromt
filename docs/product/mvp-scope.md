# MVP Scope & Release Roadmap — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu liên quan**:
  - [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md)
  - [decision-log.md](file:///d:/Project/BluePromt/docs/product/decision-log.md)

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Khóa ranh giới giữa các giai đoạn phát hành (**MVP/V1.0**, **V1.1**, **V1.2+**) nhằm đảm bảo **MVP/V1.0** đi vào vận hành thực tế nhanh, an toàn, có giá trị trọn vẹn cho cả hai nhóm người dùng và không bị phình phạm vi.

### Phạm vi
Phân bổ toàn bộ 9 phân hệ nghiệp vụ và Functional Requirements (`FR-*`) vào từng release theo phân loại MoSCoW.

---

## 2. Phân tầng Release

### 2.1 MVP / V1.0 — Nền tảng Prompt Studio & Workspace cơ bản
Trọng tâm: Người dùng có thể **tạo, phân tích, tối ưu, quản lý phiên bản, thực thi prompt đa provider**, và bắt đầu **phân tích ý tưởng phần mềm + làm rõ yêu cầu + lưu ngữ cảnh/quyết định** trong một workspace an toàn.

Bao gồm:
1. **User Management & Preferences**: Đăng ký/đăng nhập (Supabase Auth), phân biệt `general` / `technical` mode, server-side ownership + RLS.
2. **Prompt Studio hoàn chỉnh**: Input, task classification, analysis, optimization (`Generate Prompt`), evaluation cơ bản, prompt editor với biến `{{}}`, versioning bất biến, prompt library (tìm/lọc/archive), `Execute Prompt` đa provider (OpenAI, Anthropic, Gemini), export Markdown/JSON.
3. **Development Workspace nền tảng**: Tạo Project & Project Brief, Requirement Analyzer (extraction, ambiguity, missing info), Clarification & Decision Log (`Confirmed`/`Assumed`/`Pending`/`Rejected`), Project Context cơ bản và sinh bản nháp PRD.
4. **AI Provider Manager & Security Controls**: Adapter layer độc lập domain, server-only API keys, normalized error handling, rate limit/quota bảo vệ chi phí.

### 2.2 V1.1 — Workflow nhiều Phase & Artifact Review đầy đủ
Trọng tâm: Mở rộng Development Workspace thành quy trình triển khai có kiểm soát xuyên suốt nhiều phase.

Bao gồm:
- Conflict detection trong Requirement Analyzer (`FR-RA-004`).
- Technical Specification generation (`FR-SG-002`) và quản lý versioning cho Project Documents (`FR-PP-003`).
- Workflow Generator đầy đủ: Roadmap & Phases (`FR-WG-001`), Dependency Graph (`FR-WG-002`), sinh chuỗi Phase Prompts (`FR-WG-003`), Phase Approvals (`FR-WG-004`).
- Context Manager nâng cao: đóng băng `ContextSnapshot` bất biến (`FR-CM-002`) và lắp ghép Execution Context theo giới hạn token (`FR-CM-003`).
- Durable workflow (Inngest hoặc tương đương) nếu các tác vụ sinh spec/workflow nhiều bước thực sự cần chạy nền bền vững.

### 2.3 V1.2+ — Mở rộng Cộng tác, BYOK & Tích hợp ngoài
Trọng tâm: Mở rộng cho đội ngũ và tích hợp hệ sinh thái mã nguồn.

Bao gồm:
- **BYOK (Bring Your Own Key)**: Người dùng tự nhập API key riêng (mã hóa ở server/KMS).
- **Team Collaboration**: Shared workspaces, phân quyền thành viên (RBAC), bình luận/review chung.
- **Advanced File Ingestion**: Upload và phân tích tài liệu lớn (PDF, DOCX, thiết kế) có kiểm soát untrusted data.
- **GitHub / Codebase Integration**: Đọc cấu trúc repo làm ngữ cảnh (chỉ khi có phân quyền rõ ràng).
- **Sandbox Execution**: Đánh giá khả thi và thiết kế cô lập an toàn nếu có nhu cầu thực thi code thử nghiệm (không thuộc V1.0/V1.1).

---

## 3. Ranh giới cứng của MVP (Explicit Out-of-Scope / `Won't` in MVP)

Các hạng mục sau **tuyệt đối không đưa vào MVP V1.0**:
1. **Code Execution**: Không biên dịch, không chạy script/test hay thực thi mã nguồn do AI sinh ra.
2. **Application Deployment**: Không tự động deploy ứng dụng của người dùng lên Vercel/cloud.
3. **Team / Multi-tenant RBAC**: MVP chỉ hỗ trợ tài khoản cá nhân (`user_id` ownership).
4. **BYOK (User-supplied API Keys)**: MVP dùng server-managed API keys có kiểm soát quota (xem `DEC-A-002` trong `decision-log.md`).
5. **GitHub Write / PR Automation**: Không tự tạo commit hay pull request vào repo người dùng.
6. **Public Prompt Marketplace**: Không xây dựng mạng xã hội chia sẻ/mua bán prompt công khai ở V1.0.

---

## 4. Ma trận Phân loại MoSCoW theo Functional Requirements

| Priority | MVP / V1.0 | V1.1 | V1.2+ (Future / Won't in V1.0–V1.1) |
| --- | --- | --- | --- |
| **Must** | `FR-UM-001`, `FR-UM-002`, `FR-UM-004`<br>`FR-PS-001`, `FR-PS-002`, `FR-PS-003`, `FR-PS-005`, `FR-PS-006`, `FR-PS-007`, `FR-PS-008`<br>`FR-RA-001`, `FR-RA-002`, `FR-RA-003`<br>`FR-SC-001`, `FR-SC-002`<br>`FR-PP-001`, `FR-PP-002`, `FR-PP-004`<br>`FR-CM-001`<br>`FR-AP-001`, `FR-AP-002`, `FR-AP-003`, `FR-AP-004` | `FR-WG-001`, `FR-WG-003`, `FR-WG-004`<br>`FR-CM-002` | — |
| **Should** | `FR-UM-003`<br>`FR-PS-004`, `FR-PS-009`<br>`FR-SG-001` | `FR-RA-004`<br>`FR-PP-003`<br>`FR-SG-002`<br>`FR-WG-002`<br>`FR-CM-003` | — |
| **Could** | So sánh side-by-side 2 kết quả chạy (có thể thực hiện bằng lịch sử `ExecutionRun` ở V1.0 nếu chưa làm UI tách đôi) | Export toàn bộ project bundle dạng ZIP/Markdown pack | — |
| **Won't** | Code execution, App deployment, BYOK, Team RBAC, GitHub integration, Advanced file ingestion | Code execution, App deployment, Team RBAC | Xem mục 2.3 (BYOK, Team collab, File ingestion, GitHub integration, Sandbox execution) |

---

## 5. Điều kiện hoàn thành MVP V1.0 (Release Gate)

1. Toàn bộ yêu cầu `Must` của MVP V1.0 đạt acceptance criteria.
2. Không còn lỗi P0/P1 đã biết (đặc biệt về auth/ownership, rò rỉ secret, mất lịch sử version).
3. Kiểm thử tự động (Vitest cho domain/authZ/adapters + Playwright cho các luồng cốt lõi trên desktop & mobile viewport) đều chạy thực tế và đạt.
4. Responsive hoạt động trơn tru trên desktop, tablet và mobile.
5. Tài liệu triển khai, biến môi trường (`.env.example`) và database migrations đã được review đầy đủ.
