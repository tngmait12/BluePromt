# Current State & Baseline Gap Analysis — PromptForge

- **Cập nhật lần cuối**: 2026-12-01
- **Trạng thái tổng quan**: Repository đang ở trạng thái **khởi đầu (Greenfield / Empty)** tại `d:\Project\BluePromt`.

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Cung cấp một nguồn sự thật duy nhất về trạng thái hiện tại của hệ thống, đối chiếu với **PromptForge Baseline** trong Project Contract để xác định các khoảng trống (gaps), rủi ro và điều kiện chuyển sang phase tiếp theo.

### Phạm vi
Bao gồm: hiện trạng stack/công cụ, gap analysis so với baseline, trạng thái quyết định kiến trúc ban đầu, rủi ro/blockers và đề xuất bước tiếp theo.

---

## 2. Existing Stack và Package Versions

### Trong Repository
- **Chưa có package hoặc framework nào được cài đặt** (không có `package.json` hoặc lockfile).

### Công cụ môi trường Local đã xác minh
| Công cụ | Phiên bản thực tế | Ghi chú |
| --- | --- | --- |
| Node.js | `v22.14.0` | Sẵn sàng cho Next.js App Router và tooling hiện đại. |
| npm | `10.9.2` | Có sẵn. |
| pnpm | `12.25.1` | Có sẵn; phù hợp làm package manager chính nếu được chốt. |
| Git | `2.49.0.windows.1` | Có sẵn, nhưng repository chưa chạy `git init`. |

---

## 3. Gap Analysis so với PromptForge Baseline

| Hạng mục | PromptForge Baseline (Mục tiêu) | Hiện trạng | Khoảng trống (Gap) |
| --- | --- | --- | --- |
| **Version Control** | Git repository có `.gitignore`, commit history sạch | Chưa có `.git` | Cần `git init`, `.gitignore`, quy ước branch/commit. |
| **App Framework** | Next.js App Router + React + TypeScript (`strict`, tránh `any`) | Chưa có | Cần scaffold Next.js App Router và cấu hình `tsconfig.json` với `strict: true`. |
| **UI & Styling** | Tailwind CSS + shadcn/ui, responsive (desktop, tablet, mobile) | Chưa có | Cần cài đặt Tailwind CSS, khởi tạo shadcn/ui và design tokens cơ bản. |
| **Validation** | Zod ở ranh giới dữ liệu (API, forms, env, AI output) | Chưa có | Cần cài Zod và chuẩn hóa schema validation layer. |
| **Database & ORM** | PostgreSQL/Supabase + Drizzle ORM + migration có thể review | Chưa có | Cần cấu hình Supabase project, Drizzle ORM, migration workflow. |
| **Authentication & AuthZ** | Supabase Auth + server-side ownership/authorization + RLS bổ sung | Chưa có | Cần tích hợp Supabase Auth SSR và tầng authorization ở server. |
| **AI Layer** | Vercel AI SDK + adapter riêng (OpenAI, Anthropic, Gemini), multi-provider | Chưa có | Cần kiểm tra tài liệu official/stable versions, thiết kế domain-agnostic provider interface và server-only key handling. |
| **Async / Durable Workflow** | Inngest hoặc tương đương (chỉ thêm khi workflow thực sự cần) | Chưa có | Chưa cần cài ngay; đánh giá sau khi thiết kế execution/workspace flows. |
| **Testing & QA** | Vitest (unit/integration) + Playwright (E2E) + lint + typecheck | Chưa có | Cần cấu hình ESLint, `tsc --noEmit`, Vitest và Playwright. |
| **Kiến trúc & Tài liệu** | Modular monolith, domain tách biệt UI/AI provider, ADR & technical specs | Mới có 3 file audit ban đầu | Cần ADR khóa stack/versions, kiến trúc domain, data model và đặc tả MVP. |
| **Deployment & Env** | Vercel + Supabase; secrets chỉ ở server | Chưa có | Cần `.env.example`, env validation bằng Zod và thiết lập môi trường Vercel/Supabase. |

---

## 4. Trạng thái Quyết định Hiện tại

| Quyết định | Trạng thái | Ghi chú |
| --- | --- | --- |
| Hai trải nghiệm cốt lõi: Prompt Studio & Development Workspace | `Confirmed` | Theo Project Contract. |
| Prompt processing: vừa generate vừa execute | `Confirmed` | Theo Project Contract. |
| Audience: người dùng phổ thông và người làm kỹ thuật | `Confirmed` | Theo Project Contract. |
| Platform: responsive web (desktop, tablet, mobile) | `Confirmed` | Theo Project Contract. |
| AI provider strategy: multi-provider (OpenAI, Anthropic, Gemini) | `Confirmed` | Theo Project Contract. |
| Chọn package manager chính (`pnpm` vs `npm`) | `Pending` | Xem `docs/project/open-questions.md`. |
| Phiên bản exact stable của các package trong baseline | `Pending` | Cần kiểm tra tài liệu chính thức trước khi khóa trong ADR. |
| Hạ tầng Supabase project & API keys cho môi trường dev | `Pending` | Chưa có `.env` hoặc thông tin kết nối. |

---

## 5. Risks và Blockers

1. **Chưa có kiểm chứng phiên bản stable mới nhất**: Theo Project Contract, không được đoán tên method/API/SDK option hoặc khóa package version khi chưa đối chiếu tài liệu chính thức. Cần bước kiểm tra docs chính thức (đặc biệt với Next.js, Drizzle ORM, Supabase SSR, Vercel AI SDK và các provider SDKs) và ghi nguồn + ngày kiểm tra vào ADR trước khi scaffold.
2. **Chưa có Git repository**: Chưa có cơ chế theo dõi thay đổi hoặc rollback nếu bắt đầu sinh code ngay.
3. **Chưa có cấu hình môi trường Supabase & AI Provider keys**: Chưa thể kiểm thử tích hợp Auth, Database migration hoặc AI execution thực tế nếu chưa có credentials dev/local.
4. **Ranh giới phạm vi MVP chưa chốt**: PromptForge gồm hai mảng lớn (Prompt Studio và Development Workspace); nếu không chốt thứ tự ưu tiên hoặc MVP slice, dễ bị phình phạm vi khi triển khai.

---

## 6. Đề xuất bước tiếp theo

1. **Chốt các Open Questions ưu tiên cao** trong `docs/project/open-questions.md` (package manager, phạm vi MVP slice đầu tiên, môi trường Supabase local/cloud).
2. **Thực hiện Phase Architecture & ADR (chưa viết app code)**:
   - Kiểm tra tài liệu chính thức và phiên bản stable hiện hành của baseline stack, ghi nhận nguồn và ngày kiểm tra vào `docs/adr/0001-baseline-stack.md`.
   - Thiết kế kiến trúc modular monolith (`docs/architecture/system-overview.md`) và lược đồ dữ liệu lõi (bao gồm versioning, execution metadata, context snapshots, ownership).
3. **Thực hiện Phase Repository Scaffold**:
   - Khởi tạo Git, `.gitignore`, `.env.example`.
   - Scaffold Next.js App Router + TypeScript strict + Tailwind + shadcn/ui + ESLint + Vitest + Playwright.
   - Chạy kiểm chứng thực tế `lint`, `typecheck`, `test`, `build` trên skeleton trước khi code tính năng.
