# Sprint 2 — Prompt Studio Core Report

- **Ngày thực hiện**: 2026-12-02
- **Stories liên kết**: `ST-201` (Prompt Input & Variables), `ST-202` (Analyze & Clarification), `ST-203` (Generate/Optimize & Save Immutable Version), `ST-301` (AI Task Registry & Vercel AI SDK Adapter Foundation)
- **Tham chiếu**: [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md), [ai-task-registry.md](file:///d:/Project/BluePromt/docs/ai/ai-task-registry.md), [screen-specifications.md](file:///d:/Project/BluePromt/docs/design/screen-specifications.md) (`SCR-05`)

---

## 1. Thành phần đã triển khai

1. **AI Task Registry & Provider Adapter (`src/modules/ai-execution/`)**:
   - `domain/provider-port.ts`: Interface `AIProviderPort` độc lập với SDK/UI.
   - `domain/task-registry.ts`: Cấu hình tập trung `AI_TASK_REGISTRY` (`prompt_analysis@1.0.0`, `prompt_optimization@1.0.0`) + `buildIsolatedUserPayload` cô lập `<untrusted_user_content>`.
   - `infrastructure/vercel-ai-adapter.ts`: `VercelAISDKAdapter` sử dụng `ai` (`7.0.186` `generateText` + `Output.object({ schema })`) với `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, validate output lần cuối bằng Zod `safeParse()`, và chuẩn hóa lỗi (`normalizeProviderError`).
2. **Prompt Studio Domain & Application Service (`src/modules/prompt-studio/`)**:
   - `domain/schemas.ts`: Zod v4 schemas cho Request/Output, `extractTemplateVariables`, `formatPromptExport` (`.md` / `.json`).
   - `application/prompt-studio-service.ts`: `PromptStudioService` độc lập hoàn toàn với React, giữ nguyên trạng thái `Assumed` cho các giả định suy luận, lưu `taskId` & `templateVersion`, và retry có giới hạn.
   - `infrastructure/drizzle-prompt-repository.ts`: Lưu `prompts` + `prompt_versions` bất biến trong transaction, kiểm tra `assertResourceOwnership`.
3. **API Routes & Prompt Studio UI**:
   - `POST /api/studio/analyze`, `POST /api/studio/generate`, `POST /api/studio/save` (đều yêu cầu session xác thực).
   - `src/app/studio/page.tsx` & `src/components/studio/prompt-studio-workspace.tsx`: Hỗ trợ Guided/Advanced mode, tiếng Việt/Anh, mức chi tiết, chỉnh sửa Objective/Context/Input/Task/Constraints/Expected Output, xác nhận Assumptions (`Assumed` → `Confirmed`), xem Missing Info, hiển thị `loading`/`partial`/`validation error`/`provider error`/`retry`, và Copy / Export / Save Version.
   - Mở khóa điều hướng `Prompt Studio` (`/studio`) trong `AppShell` và `DashboardView`.
