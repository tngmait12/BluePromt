# Prompt 17 — Readiness

**Kết luận: NOT READY** tại commit `ecf8d57` ngày 02/12/2026. Nền app, auth guards, versioning, migration và SDK adapter đủ để khoanh vùng công việc. Cần chốt và kiểm chứng ba dependency P1 trước khi bắt đầu đường execution có quyền gọi provider.

| Gate | Dependency và cách mở gate |
| --- | --- |
| P1 — Model identity | `prompt_executions.ai_model_id` yêu cầu UUID trong DB nhưng model API quảng bá catalog tĩnh có sáu slug, seed chỉ có ba. Chốt dữ liệu nào làm nguồn quyết định model có thể chạy, cách ánh xạ slug → UUID và cách lưu model thực trả. Đồng bộ fixture/seed và kiểm chứng ít nhất một model hợp lệ mỗi provider dự kiến mở. Gemini cần sửa catalog trước, vì hai ID hiện có khác vòng đời/ID công bố. Xem [audit Prompt 16](antigravity-to-codex-audit.md#prompt-16--kiểm-tra-theo-thành-phần). |
| P1 — Ownership và đường ghi | Chọn một Supabase local/dev cô lập, xác minh role từ DB runtime, grants, migrations/journal và RLS bằng hai user. Policy execution ghi theo `user_id` của row. Điều kiện trên owner của prompt version và quyền ghi state/event do server kiểm soát cần thiết kế rõ trước khi mở endpoint. |
| P1 — Usage và terminal behavior | Adapter biến token thiếu thành 0, bỏ các chi tiết provider, mặc định dùng retry SDK và diễn giải abort theo hơn một đường. Chốt contract phân biệt unknown/actual/derived/estimate, timeout/cancel/provider error và quota reservation/reconciliation. Khóa retry policy và kiểm chứng các trường hợp này bằng fixture offline qua adapter thật trước khi dùng làm nguồn accounting. |

Không có nguyên văn `PromptForge_AI_Project_Prompt_Pack.md` trong phạm vi đã tìm. Ma trận dưới đây dựa vào yêu cầu mục 6 người dùng cung cấp, đối chiếu `FR-PS-008`, `FLOW-F/FLOW-L`, `ST-302`/`ST-303`, `docs/api/endpoint-contracts.md` §3/§8 và `docs/api/streaming-contract.md`. Danh sách đầu vào nhảy từ 2 sang 4. Không thể xác minh mục 3 hoặc các điều kiện riêng của Prompt Pack. Kế hoạch vẫn bao gồm validation/biến vì các contract hiện có yêu cầu việc đó.

## Từng yêu cầu và phạm vi tái sử dụng

| Mục | Tình trạng tại HEAD | Evidence và việc còn lại |
| --- | --- | --- |
| 1. Chọn version/provider/model | Partial | `VersionManagerView` có lịch sử và chọn version cho thao tác hiện có. `GET /api/ai/providers` và `GET /api/ai/models` có auth. Chưa có execution form hoặc bộ lọc theo model thực sự runnable. |
| 2. Kiểm tra quyền trên server | Partial | `requireAuthenticatedUser`, `assertResourceOwnership` và `DrizzleLibraryRepository.getPromptWithVersions` là mẫu reuse. Execute cần truy vấn owner + prompt + version theo cả ba khóa trước khi ghi/gọi AI. |
| 4. Tạo execution record | Partial | `src/infrastructure/db/schema/executions.ts` có `promptExecutions` và FK. Chưa có use case ghi record. |
| 5. Gọi adapter | Partial | `VercelAISDKAdapter` có text/stream. Call site thực tế là structured Studio/evaluate. Runtime selection cần kiểm tra configured/enabled, lifecycle, capability, model FK và bounds. |
| 6. Stream chuẩn hóa cho client | Partial | Adapter có `text-delta`/`finish`/`error`. Chưa có HTTP SSE, mapping event lifecycle hoặc client consume. |
| 7. Lưu final output và usage | Partial | Có `output_text` và `usage_records`, chưa có writer hoặc transaction chốt run và accounting. |
| 8. Terminal state | Partial | DB cho `pending/succeeded/failed/cancelled`. Docs SSE dùng event `completed` khi DB đã `succeeded`. Chưa có cơ chế chuyển trạng thái có điều kiện hoặc xử lý tranh chấp. |
| 9. History và lỗi hành động được | Missing | `/executions` là nav disabled, chưa có route. `AppError` và provider classifier cung cấp điểm bắt đầu cho error response, cần giữ mã lỗi phân biệt remediation. |
| 10. Disconnect/reconnect/cancel | Partial | Adapter nhận `AbortSignal` có timeout. Chưa nối theo HTTP, chưa có cancel endpoint, history polling, durable cancellation hoặc replay. |
| 11. Idempotency | Missing | `Idempotency-Key` có trong API spec. Chưa có unique key, fingerprint, transaction claim hoặc dedup runtime. |
| 12. Partial output | Missing | Adapter buffer text trong request và schema có `output_text`. Chưa có cách lưu, phân biệt partial/final hoặc recovery. |
| 13. Usage thực provider | Partial | `NormalizedAIUsage` chỉ có ba số bắt buộc. Cả ba phương thức default field thiếu về 0 và cộng total. Cần preserve provenance và phần provider-specific xuất hiện ở stream hoặc non-stream. |
| 14. Cost | Missing | Không thấy pricing config cho execution hay cách lưu cost. Giữ cost unknown nếu thiếu phiên bản/basis pricing hoặc thiếu dữ liệu cần để tính. |
| 15. Quota server | Partial | Có bảng quota, trigger và bootstrap. Chưa có guard/reservation/reset độc lập hoặc reconciliation chạy thật. Các route structured đang gọi AI độc lập, cần quyết định chúng có dùng chung ngân sách hay không. |
| 16. Key do server quản lý | Partial | `provider-factory.ts` và `env.server.ts` server-only, catalog route không trả tên key. Bảo toàn đường này và chặn trường ngoài contract trong DTO mới. Execute route chưa tồn tại. |

## Kế hoạch triển khai sau khi các gate được mở

1. **Chốt boundary và môi trường**. Đối chiếu Prompt Pack hoặc lấy xác nhận dùng scope/source hiện có. Chọn nguồn catalog có mapping UUID, fixture có hai user, scope Studio và hành vi trạng thái. Chọn runtime và khai báo giới hạn thời gian SSE thực tế theo môi trường deploy trước khi cam kết thời lượng cho UI. Tái sử dụng guard, AppError, adapter port, provider factory/catalog và mock.
2. **Kiểm chứng adapter offline**. Dùng SDK thật với transport fixture cho OpenAI/Anthropic/Google. Giữ reported counters và raw finish reason/model ID hữu ích đã allowlist, phân biệt derived total và budget estimate, giữ unknown khi stream bị ngắt. Tách cancellation do user/disconnect và timeout. Đề xuất `maxRetries: 0` cho execution MVP để khóa behavior và giảm billing trùng. Retry tường minh tạo lần chạy mới. Studio structured giữ policy riêng sau khi đo tổng số attempt.
3. **Đặt invariant DB và idempotency**. Ánh xạ owner → version → execution → usage, chốt grants cho role server, ràng buộc unique `(user_id, idempotency_key)` và fingerprint từ request chuẩn hóa gồm version/provider/model/variables/options. Duplicate cùng payload trả lại execution đã có. Cùng key khác payload trả conflict. Claim và reserve quota trong một transaction trước provider call. Chọn cách chốt tách biệt từ quota theo ngày/tháng, điều kiện chuyển terminal một lần, ghi usage/event và giải phóng/đối soát reservation có khóa nguyên tử. Bổ sung xử lý stale pending và usage chưa biết khi process chết.
4. **Nối HTTP execution**. Owner-scoped version lookup bằng session. Validate biến từ schema version, size/allowlist, model/lifecycle/capability, template rendering có giới hạn và token budget. Dữ liệu biến nằm ở user content, app system instruction do server kiểm soát. Sau claim bền vững mới gọi adapter ngoài DB transaction. Hỗ trợ JSON khi `stream:false` và SSE `started`/`delta`/`metadata` → đúng một terminal event. Phát terminal sau DB commit, có thể dùng detail để recover sự kiện mất.
5. **Nối UI, history và cancel**. Từ version manager hoặc Studio đã lưu, cho chọn version/model khả dụng, nhập biến, Run, stream, cancel và mở history/detail owner-scoped. Đề xuất MVP dùng fetch SSE và reconnect bằng đọc/poll detail, không tự tạo run khi reconnect. Cancel đồng bộ truyền abort tới request đang giữ stream. Cancel endpoint nhiều instance cần ghi dấu bền vững và báo trạng thái chính xác theo khả năng stop upstream. Giữ partial đã nhận với giới hạn byte/token và cờ partial khi cancel/fail theo policy. Quyết định checkpoint và retention trước khi hứa khôi phục sau process crash.
6. **Mở usage/quota và xác minh dọc**. Quota API hiển thị server counters và kỳ reset, tách provider rate limit/account quota khỏi quota của PromptForge. Cost chỉ hiển thị nếu có pricing config theo provider/model/thời điểm/tier, quy tắc tính cache/thinking phù hợp và usage đủ. Gắn nhãn estimate và lưu pricing basis nếu tính. Chạy bộ kiểm tra dưới đây trước khi bật real provider.

### DB / API / UI dự kiến

- **DB**. Tận dụng `prompt_executions`, `execution_events`, `usage_records`, `usage_quotas` và `quota_events`. Xem xét migration cộng thêm cho idempotency/fingerprint, quota windows/reservation và usage provenance với số nullable, metadata allowlist và optional pricing basis. Kiểm tra policy/grant, owner version, terminal transition, partial flag, backfill/index, tính tương thích history cũ và distinct actual model. Version/context của phase nằm ngoài đề xuất Studio-only, cần xác nhận nếu đưa vào.
- **API**. `POST /api/prompts/{promptId}/execute`, `GET /api/executions`, `GET /api/executions/{id}`, `POST /api/executions/{id}/cancel` và `GET /api/usage/{quota,history}` theo hợp đồng hiện hữu. Xác định JSON envelope trước stream, lỗi SSE sau khi stream bắt đầu, duplicate semantics, ánh xạ `succeeded` ↔ `completed`, cursor/filter, ID validation và error/action cho từng class.
- **UI**. Điều khiển chạy từ saved version, selector dựa trên runnable catalog, input variables, output/partial/usage, trạng thái reconnect/cancel, lỗi có hành động phù hợp và history/details. Kiểm tra keyboard/focus, aria-live vừa đủ khi stream, trải nghiệm Guided/Advanced và layout mobile.

## Test plan và acceptance checklist

- [ ] Unit: DTO bounds/model lifecycle/unknown provider, version variables và rendering, quota budget/period rollover, idempotency fingerprint, status mapping, redaction và pricing unknown/estimate.
- [ ] Adapter offline: kiểm tra request/response/stream fixture **từng** vendor, schema native/fallback phù hợp, SDK retry tắt cho execute, abort trước/sau delta, timeout, malformed output, missing vs zero, cached/reasoning tokens, finish và model thực trả.
- [ ] Supabase/PostgreSQL cô lập: migrations + seed có bằng chứng, thử 2 user với DB runtime role và authenticated role, owner-only read, ghi execution/usage/quota đúng boundary, kiểm tra direct API writes nếu có grants. Database từ chối quan hệ owner không hợp lệ theo thiết kế đã chọn.
- [ ] Integration: cùng key song song chỉ có một claim/reservation/provider call, trùng key khác payload conflict, vượt quota không gọi provider, finalize chỉ ghi usage một lần, race cancel/success và fail/pending recovery không ghi đè terminal. Provider failure và quota app có error code riêng.
- [ ] SSE/E2E: chọn version cũ và provider/model, hiển thị delta, đối chiếu output/usage sau reload, kiểm chứng JSON mode, reconnect bằng detail và cancel chỉ lưu partial đã nhận theo policy. History lọc đúng owner, hai tab không tạo run trùng và người dùng nhìn thấy lỗi có thể hành động.
- [ ] Chạy lint/typecheck/unit/build và E2E trên browser fixture, kiểm tra token/cost metadata được provenance đúng, API/stream/log/export không lộ credential. CI unit xanh không thay thế DB/adapter integration.

## Pending cần user xác nhận

| Quyết định | Đề xuất để duyệt |
| --- | --- |
| Nguồn scope | Cung cấp bản Prompt Pack hoặc xác nhận dùng mục 6 và contracts trong repo làm scope chuẩn, gồm mục 3 đang thiếu và phạm vi Studio-only so với phase execution V1.1. |
| DB runtime và source of truth catalog | Chọn Supabase Local hoặc dev cô lập, role ghi execution/quota, nguồn đồng bộ catalog và các model sẽ mở. Duy trì slug ở API và ánh xạ sang UUID đã kiểm chứng là một phương án giữ FK hiện có. |
| Quota và accounting | Chốt timezone/window reset, limits/rate-limit, nguồn token budget, xử lý usage unknown/fail/cancel, phạm vi áp quota cho Studio structured và hiển thị cost. Đề xuất cost để trống khi thiếu pricing hoặc usage. |
| Reconnect/cancel/retention | Duyệt đọc lại status qua detail, policy giữ partial/output và biến nhập, hành vi khi process mất, policy cancel nhiều instance và nhu cầu resume/replay nếu có. |

Trạng thái của những đề xuất trên là Pending. Đường tiếp theo phụ thuộc review và giao việc của người dùng.
