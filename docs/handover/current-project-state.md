# PromptForge — Current project state

Checkpoint 02/12/2026 (Asia/Saigon). Code được review là working tree trên `main`, với HEAD `ecf8d57`.

| Mục | Trạng thái |
| --- | --- |
| Last Completed Prompt | Chưa có mốc hoàn thành có thể xác nhận từ bằng chứng hiện có. Commit gần nhất mang nhãn **Prompt 16**, `ecf8d57`. Audit trước ghi Prompt 16 là **Partial**. |
| Prompt hiện tại | **Prompt 17 — Prompt Execution, Streaming, Usage & Quota** đã triển khai trong working tree. **Prompt Completed: NO. Acceptance Criteria: PARTIAL.** |
| Current Sprint | **Sprint 3** — multi-provider execution, streaming và quota. Code của `ST-302`/`ST-303` đã nối. Còn thiếu bằng chứng cho acceptance về provider thực tế và E2E execution có session. |
| Next Prompt | **Prompt 18** theo thứ tự, tên và phạm vi gốc chưa xác minh vì Prompt Pack vắng. Sprint plan đặt `ST-401` (Project/Requirement Analyzer) trước `ST-402` (Clarification/Decision Log). |

## Completed features và implementation

- Người dùng mở phiên bản đã lưu từ Library, chọn version, provider, model, nhập biến rồi chạy. `PromptExecutionPanel` gọi catalog execution có auth. Catalog runtime giao allowlist trong code với flags DB và key có cấu hình server. Prompt Studio, Library, versioning, evaluation và export vẫn dùng các entry point trước đó.
- `ExecutionService.prepare` xác thực version theo owner, kiểm tra biến, model và capability. Repository khóa row quota theo user, kiểm tra request/ngày và budget token/tháng theo UTC, tạo execution `pending` và chuyển `running` trước khi gọi `VercelAISDKAdapter`. Adapter tiếp tục dùng ba SDK hiện có trong modular monolith. Execution tắt retry tự động.
- Route `POST /api/prompts/{promptId}/execute` hỗ trợ SSE và JSON. Event `started`/`delta`/`metadata` đi trước terminal. SSE `completed` tương ứng DB `succeeded`. Finalization ghi output, usage, quota và event trong transaction. Hủy, timeout và provider error có đường xử lý riêng.
- Cùng owner/key/payload quay lại execution hiện hữu, khác payload trả `409`. Khi mất mạng, client poll detail nếu có ID và gửi lại cùng key nếu chưa nhận ID. Cancel ghi intent vào DB, đồng thời transport có thể chuyển abort xuống adapter. Checkpoint mỗi giây khi partial text thay đổi. Lease 75 giây cho phép recovery trên lượt đọc/claim tiếp theo.
- `/executions` và detail có filter, pagination, trạng thái, output, lỗi gợi ý xử lý và usage. API usage và quota là owner-scoped. Usage thiếu giữ `null`. Provider total và total cộng từ hai count có provenance tách biệt. Budget giữ chỗ là estimate riêng. `cost: null` vì chưa có pricing config xác minh.

## Acceptance review

| Tiêu chí | Kết quả | Bằng chứng và phần còn mở |
| --- | --- | --- |
| Chọn saved version/model, kiểm tra owner, capability và key | PASS (cô lập) | Component test chọn version cũ. Route/DB fixture từ chối version khác owner, model ngoài allowlist, thiếu biến và trường provider credential. Catalog thực thi có wiring server và DB. |
| `AC-F-01` — SSE, output/usage/history trên OpenAI, Anthropic, Gemini | PARTIAL | Route handlers thật + PostgreSQL + mock provider chứng minh SSE/JSON và persistence. Browser smoke hiện tại chưa chạy execution có session. Chưa xác minh request/stream/usage thực tế từng SDK với môi trường đích. |
| `AC-F-02` — cancel, disconnect/reconnect và partial | PASS (cô lập) | Integration xác minh cancel cross-request, disconnect lưu partial và replay cùng ID. Component test đọc SSE bị tách và reconnect qua detail. Hành vi abort và timeout của proxy/provider đích còn cần smoke. |
| `AC-F-03`, `SEC-08` — retry/idempotency/quota | PASS (Execute cô lập) | POST cùng key song song chỉ gọi provider một lần. Key khác tạo run mới. Quota 429 chặn dispatch. UI dùng nút **Chạy prompt** để tạo lượt mới, chưa có nhãn Retry riêng khi lượt cũ thất bại. |
| `AC-F-04`, `SEC-03`/`SEC-05` — trust boundary và secrets | PARTIAL | Code giữ system instruction ở server và nội suy user variables trong user message. DTO từ chối field key. Diff scan và 59 client build assets không có phát hiện theo mẫu đã kiểm. Cần fixture execution với SDK thật để kiểm tra dữ liệu đối kháng chỉ đi vào user message và response không lộ thông tin nội bộ. |
| `AC-L-01`/`AC-L-02` — quota và lỗi provider | PASS cho quota Execute cô lập, PARTIAL cho provider thực tế | DB integration kiểm 429 quota và mô phỏng provider 429/5xx, có output lỗi và lỗi actionable. Chưa có browser execution hoặc live wire proof cho provider timeout/usage. Analyze/Generate/Evaluate vẫn dùng pipeline riêng và chưa được quota này bảo vệ. |
| Usage thực tế, estimate và cost | PASS (cô lập) | Unit test bao phủ count thiếu, count bằng 0, raw metadata Gemini và provenance của total. Reservation giữ riêng. Không có cơ sở để hiển thị tiền. |

Tiêu chí đối chiếu theo yêu cầu Prompt 17 trong phiên, [acceptance criteria](../requirements/acceptance-criteria.md), [Sprint backlog](../implementation/epics-and-backlog.md) và [execution report](../implementation/sprint-3-execution-and-usage.md). Tình trạng kiểm chứng browser/SDK là lý do chưa đóng Prompt 17.

## Modified files và architecture

| Nhóm | Tệp thực tế |
| --- | --- |
| Application/domain mới | `src/modules/ai-execution/application/{execution-errors,execution-service,execution-stream,usage-quota-service,usage-quota-service.test}.ts` và `domain/{execution-contract,execution-store}.ts`. |
| AI infrastructure | Thêm `src/modules/ai-execution/infrastructure/{drizzle-execution-repository,execution-runtime,normalize-usage,normalize-usage.test,execution-pipeline.integration.test}.ts`. Sửa `infrastructure/{error-classifier,error-classifier.test,vercel-ai-adapter}.ts` và `domain/{provider-port,model-catalog,task-registry}.ts`. |
| HTTP | Thêm `src/app/api/prompts/[promptId]/execute/route.ts`, `src/app/api/executions/{route.ts,[executionId]/route.ts,[executionId]/cancel/route.ts}` và `src/app/api/usage/{quota,history}/route.ts`. Sửa `src/app/api/ai/models/route.ts` và `src/shared/errors/app-error.ts`. |
| UI | Thêm `src/app/executions/{page.tsx,[executionId]/page.tsx}` và `src/components/executions/{execution-client.ts,execution-detail-view.tsx,execution-status.ts,execution-usage.tsx,prompt-execution-panel.tsx,prompt-execution-panel.test.tsx}`. Sửa page version, `version-manager-view.tsx` và `components/workspace/{navigation-config.ts,app-shell.test.tsx}`. |
| Database | Thêm `drizzle/0003_execution_pipeline.sql` và `drizzle/meta/0003_snapshot.json`. Sửa `drizzle/meta/_journal.json`, `src/infrastructure/db/schema/executions.ts` và `src/infrastructure/db/seed.ts`. |
| Tài liệu | Thêm `docs/implementation/sprint-3-execution-and-usage.md` và báo cáo này. Sửa `docs/api/{endpoint-contracts.md,streaming-contract.md,openapi.yaml}`. |

Review không thấy thay đổi package/lockfile, auth middleware hay deployment config. Các service mới đi qua provider port, auth guard và Drizzle hiện hữu. Thay đổi liên quan Prompt Studio là mặc định Google chuyển sang `gemini-3.5-flash-lite` và usage/error contract dùng chung được mở rộng. Các regression tests hiện có pass. Chưa kiểm chứng live analyze/optimize/evaluate sau đổi model mặc định. Lần bàn giao chỉ thêm báo cáo này.

## Database Changes và Migration Status

- `0003` thêm trạng thái `running`, idempotency key/fingerprint, quota reservation, lease/cancel markers, finish reason và actual model ID. Unique index đặt scope theo user/key. Usage cho phép count thiếu và có JSON metadata. Migration thu hồi direct writes từ app-user roles, thêm trigger kiểm tra owner của prompt version và đồng bộ model catalog.
- Migration `0000`–`0003` đã áp dụng bằng Drizzle migrator trên PostgreSQL cô lập với auth schema/roles giả lập. Kiểm tra nâng từ `0002` có seed legacy xác nhận giữ ID và output của execution, model gốc và token counts. Task config chuyển sang Gemini model mới và direct INSERT của `authenticated` bị thu hồi.
- Journal có bốn tag duy nhất, snapshot chain khớp. `drizzle-kit generate` trên bản sao trả `No schema changes, nothing to migrate`. Môi trường Supabase đích chưa được xác định và chưa áp migration ở lần bàn giao.

## Test Results

Chạy từ snapshot độc lập, bỏ env kết nối/key thật khỏi process. PostgreSQL chỉ nghe loopback với database test trống và provider/session fixture.

| Kiểm tra | Lệnh và kết quả |
| --- | --- |
| Lint | `pnpm lint` — PASS. |
| Typecheck | `pnpm exec next typegen` rồi `pnpm typecheck` — PASS, build đã bắt đầu sau khi cả hai lệnh exit 0. |
| Unit/component | `pnpm test --exclude '**/*.integration.test.ts'` — PASS, 50/50 tests trên 21 file. |
| Integration | `pnpm exec vitest run src/modules/ai-execution/infrastructure/execution-pipeline.integration.test.ts` với `PROMPTFORGE_TEST_DATABASE_URL` loopback — PASS, 10/10. |
| Schema và migration | `pnpm exec drizzle-kit generate --dialect=postgresql --schema=./src/infrastructure/db/schema/index.ts --out=./drizzle --name=handover_check` — PASS, không sinh migration. Upgrade fixture `0002 → 0003` PASS. |
| Production build | `pnpm build` — PASS, exit 0. Next build xác nhận route Execute, cancel, history và usage. Có cảnh báo convention `middleware` deprecated. |
| Browser smoke mặc định | `CI=1` và `pnpm test:e2e` — exit 1, 1 pass và 2 fail do thiếu Playwright Chromium headless shell. |
| Browser smoke với Chrome | `CI=1` và `pnpm test:e2e --config handover-playwright.config.ts` — PASS, 3/3. Config tạm chỉ chọn Chrome đã cài và nằm ngoài repo. |
| Authenticated execution E2E và live provider | Chưa chạy. Browser suite repo mới có smoke landing, auth controls và unauthenticated lifecycle. Smoke unauth chấp nhận 401 hoặc 500. |

## Known Issues và Pending Tasks

1. Chạy một browser E2E từ saved version với session có auth qua HTTP, SSE, Cancel và lịch sử. Dùng môi trường đích đã xác định để xác minh cookie, proxy/disconnect và provider abort. Kiểm tra ít nhất một model được bật ở từng provider, bao gồm usage thực tế và error envelope. Đóng các acceptance còn `PARTIAL` sau khi có bằng chứng.
2. Thêm coverage ở ranh giới adapter cho user-content isolation, malformed/timeout và live compatibility. Khi vận hành, runtime DB role cần grants đúng sau `0003`. Flow Studio dùng cùng adapter và Google mặc định mới nên nằm trong smoke regression.
3. Quota hiện giới hạn Execute. Nếu áp dụng yêu cầu quota cho mọi tác vụ AI theo `AC-L-01`, cần nối riêng Analyze/Generate/Evaluate và xác nhận chính sách accounting. Runtime chỉ phục hồi partial đến checkpoint gần nhất khi process chết, kết nối lại đọc detail, và upstream có thể tiếp tục tính phí sau Cancel.
4. Toolchain vẫn báo 3 dependency test cần Node mới hơn 22.14.0. Next.js build cảnh báo convention `middleware` deprecated. Legacy usage chưa có `usage_metadata` nên detail giữ provenance chưa biết, API usage history vẫn đọc được cột count gốc.

## Dependencies và Git checkpoint

- Prompt 17 phụ thuộc saved version từ `ST-201`/Prompt 14–15, auth/ownership Prompt 12, app shell Prompt 13, provider adapter `ST-301`/Prompt 16, Drizzle/PostgreSQL, migration `0003` và credential provider do server quản lý. CI/unit suite có thể chạy không có credential. Integration suite cần database PostgreSQL loopback trống.
- `main` ở `ecf8d57`, trùng remote-tracking ref local `origin/main`. Không có stage hoặc commit trong bàn giao. Có 18 tệp tracked chỉnh sửa, 29 tệp mới của Prompt 17 và báo cáo này. Tệp `.vscode/settings.json` và ba handover audit cũ đã tồn tại trước checkpoint, nên tách khỏi checkpoint tính năng.
- `git diff --check` và staged diff check pass. Quét mẫu key AI/GitHub, JWT, private key và DB URL có credential trên 50 tệp thay đổi trước khi tạo báo cáo, không gồm VS Code settings, không phát hiện candidate. Quét bốn tên biến bí mật server trong 59 client build assets cũng không có kết quả trùng. `.env`/`.env.local` đang ignored, chỉ kiểm tra trạng thái file. `.env.example` là template tracked.
- Commit message đề xuất `feat(execution): stream saved prompt runs and enforce usage quotas`. Sau khi hoàn tất gate Prompt 17, đối chiếu bản Prompt Pack để xác nhận Prompt 18. Backlog hiện ưu tiên `ST-401` trước `ST-402`.
