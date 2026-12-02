# Sprint 2 — Prompt Quality Evaluation, Versioning & Library Report

- **Ngày thực hiện**: 2026-12-02
- **Stories liên kết**: `ST-203` (Evaluation, Version Comparison & Restore), `ST-204` (Prompt Library, Tags, Archive & Export)
- **Tham chiếu**: [product-specification.md](file:///d:/Project/BluePromt/docs/product/product-specification.md), [screen-specifications.md](file:///d:/Project/BluePromt/docs/design/screen-specifications.md) (`SCR-06`, `SCR-07`)

---

## 1. Thành phần đã triển khai

1. **Database Schema & Ordered Migration**:
   - Cập nhật `prompts.is_favorite` (`boolean NOT NULL DEFAULT false`) trong `src/infrastructure/db/schema/prompts.ts`.
   - Sinh migration `drizzle/0002_dear_shooting_star.sql`.
2. **Prompt Quality Evaluator**:
   - Bổ sung `prompt_evaluation@1.0.0` trong `src/modules/ai-execution/domain/task-registry.ts`.
   - `PromptEvaluationOutputSchema` & `PromptEvaluatorService` (`src/modules/prompt-studio/application/prompt-evaluator-service.ts`) đánh giá 7 khía cạnh (`clarity`, `context_sufficiency`, `completeness`, `consistency`, `constraints`, `output_definition`, `testability`) kèm `evidence`, `reason`, `severity`, `actionableSuggestions`, và disclaimer nhấn mạnh điểm số chỉ là hướng dẫn heuristic.
3. **Versioning, Library & Export Services + APIs**:
   - `DrizzleLibraryRepository` (`src/modules/prompt-studio/infrastructure/drizzle-library-repository.ts`): Mọi query/mutation đều kiểm tra ownership (`user_id = actorUserId` + `assertResourceOwnership`).
   - `computeVersionDiff` & `formatSafePromptExport` (`src/modules/prompt-studio/domain/lifecycle-schemas.ts`): So sánh diff theo dòng/biến; export Markdown/JSON sạch không chứa secret hay internal system prompt.
   - API routes: `GET /api/prompts`, `GET/PATCH /api/prompts/[promptId]`, `GET/POST /api/prompts/[promptId]/versions`, `POST /api/prompts/[promptId]/versions/[versionNumber]/restore`, `POST /api/prompts/[promptId]/evaluate`, `GET /api/prompts/[promptId]/export`.
4. **UI Screens**:
   - `/library` (`src/app/library/page.tsx`, `src/components/library/prompt-library-view.tsx`): Search, filter (`taskType`, `tag`, `favoriteOnly`, `archived`), sort, pagination, favorite/archive/tag/export, empty/loading/error states.
   - `/prompts/[promptId]/versions` (`src/app/prompts/[promptId]/versions/page.tsx`, `src/components/prompts/version-manager-view.tsx`): Lịch sử version bất biến, lưu version mới kèm `changeSummary`, so sánh diff 2 versions, Restore tạo version mới không xóa lịch sử, đánh giá chất lượng 7 khía cạnh và export `.md`/`.json`.
   - Mở khóa `Prompt Library` (`/library`) trên `AppShell` và `DashboardView`.
