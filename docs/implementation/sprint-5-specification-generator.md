# Sprint 5 — Specification Generator cho Project Workspace

Specification Generator dùng cùng nguồn context với Workspace và lưu mỗi lần sửa hoặc duyệt bằng một bản ghi mới trong `document_versions`.

**Triển khai.** Tab **Tài liệu** đọc tám template v1 từ `source/config/specifications/` qua danh mục phía server. Người dùng có thể xem blocker, mở nguồn, xem trước, chỉnh sửa hoặc sinh lại một mục, tải Markdown, so sánh với phiên bản cha và duyệt theo hai bước. Mỗi lệnh ghi gửi `Idempotency-Key`. Khi nhận `processing`, UI dùng lại key và payload để lấy kết quả. Sau khi đã bổ sung nguồn cho một kết quả `blocked`, lần sinh mới dùng key mới. Migration `0006_specification_generator` bổ sung lịch sử và idempotency. Migration `0007_specification_quota` ghi số token của từng lượt gọi provider và tính vào quota AI chung.

## 1. Điểm tích hợp đã kiểm tra trong repo

| Thành phần hiện có | Ý nghĩa đối với generator |
| --- | --- |
| `ProjectContext` và `DrizzleWorkspaceRepository.getProjectContext(actorId, projectId)` | Transaction đọc khóa project theo cả ID và owner. Kết quả gồm project, `sourceBrief`, readiness, requirements và decisions theo trạng thái, notes có `isActive = true`. Decisions gồm quyết định thủ công và quyết định clarification thuộc analysis hiện hành. Dùng chung phần đọc trong transaction cho generation và kiểm tra lại lúc lưu. |
| `assembleBrief`, `briefDetails`, `briefRevision` | Brief gồm văn bản dán và các trường description, vision, targetUsers, platforms, constraints, goals. Revision của brief không bao quát thay đổi requirement, decision hoặc note. |
| `project_requirements`, `project_decisions`, `getAnalysisReadiness` | Requirement có UUID, code, category, priority, status và `decisionId` tùy chọn cùng project. Decision có UUID, code, topic, text, rationale, impact. Mã candidate của Analyzer khác mã requirement đã lưu, ví dụ `REQ-1` và `R2-REQ-1`. Analysis lưu liên kết `requirementId` sau khi accept. |
| `project_documents`, `document_versions`, `readDocuments`, `markDocumentsStale` | Header có `latest_version_number` và `context_stale`. GET hiện trả phiên bản mới nhất theo con trỏ đó. Cờ stale hiện áp dụng ở cấp project cho tài liệu có head chưa approved. Index unique đã có trên `(document_id, version_number)`. |
| Migration `0001` và `0005` | Trigger `trg_immutable_document_versions` chặn UPDATE/DELETE trên **mọi** version. RLS giới hạn đọc theo owner. Quyền ghi bảng tài liệu của PUBLIC, anon và authenticated đã bị thu hồi. `review_status` trong schema thực tế là text, mặc định draft. |
| Tab Documents, routes và AI runtime | Tab hiện hiển thị `contentMd` trong `<pre>`. Routes documents mới có GET danh sách/chi tiết. `workspaceRoute` lấy actor từ session. Registry runtime có bốn task cho Requirement Analyzer. Cổng provider có `generateStructured`, Analyzer kiểm tra kết quả bằng Zod v4. |

Nguồn đối chiếu trong repo gồm [contract repository](../../src/modules/workspace/domain/workspace-repository.ts), [repository Drizzle](../../src/modules/workspace/infrastructure/drizzle-workspace-repository.ts), [Planner](../../src/modules/workspace/domain/project-planner.ts), [readiness](../../src/modules/workspace/domain/workspace-model.ts), [schema DB](../../src/infrastructure/db/schema/workspace.ts), [trigger bất biến](../../drizzle/0001_rls_policies_and_triggers.sql), [quyền ghi](../../drizzle/0005_project_planner.sql), [trang Documents](../../src/app/projects/%5BprojectId%5D/documents/page.tsx) và [AI task registry](../../src/modules/ai-execution/domain/task-registry.ts).

Thiết kế mở rộng `FLOW-I`, `AC-I-01/02` và hợp đồng `specs/generate` từ PRD, Tech Spec sang tám loại. Hai slug và task ID đã được mô tả cho PRD và Tech Spec được giữ lại. Mọi loại dùng cùng hợp đồng section có dẫn nguồn, kể cả khi sinh Tech Spec sau PRD. Markdown của PRD cũ không trở thành nguồn xác nhận cho Tech Spec. [User flows](../requirements/user-flows.md) · [Acceptance criteria](../requirements/acceptance-criteria.md) · [Endpoint contracts](../api/endpoint-contracts.md) · [AI task design](../ai/ai-task-registry.md)

## 2. Template có version và generation tasks

Cấu trúc **dự kiến** tại thư mục gốc của repo

```text
source/config/specifications/
  registry.json
  shared/1.0.0/generation.json
  templates/
    prd/1.0.0/template.json
    functional_spec/1.0.0/template.json
    business_rules/1.0.0/template.json
    user_stories/1.0.0/template.json
    tech_spec/1.0.0/template.json
    architecture_overview/1.0.0/template.json
    database_design_brief/1.0.0/template.json
    api_contract_brief/1.0.0/template.json
```

`registry.json` ánh xạ `docType → activeVersion, availableVersions, taskId`. Mỗi `template.json` khai báo `docType, templateVersion, schemaVersion, sharedVersion, title.{vi,en}, sections[]`. Mỗi section có `key` ổn định, heading theo locale, hướng dẫn sinh, nhóm nguồn được phép, điều kiện đủ input và câu hỏi khi thiếu. Điều kiện là mã predicate trong danh mục domain kèm tham số JSON đã validate. `generation.json` chứa chỉ dẫn chung cho generate/regenerate, nhãn phân loại và quy tắc render. Template chỉ mô tả cấu trúc và câu hỏi, không chứa dữ kiện mẫu có thể lọt vào tài liệu thật.

| Loại tài liệu | Task ID | Các section chính theo thứ tự | Điều kiện sinh phần cốt lõi |
| --- | --- | --- | --- |
| Product Specification / PRD | `product_spec_generation` | Mục tiêu, người dùng, phạm vi, tiêu chí thành công | Có mục tiêu sản phẩm và phạm vi nhận diện được từ nguồn. Nếu chưa có chỉ số thành công, hiện câu hỏi tùy chọn. |
| Functional Specification | `functional_spec_generation` | Tác nhân, luồng chính, ngoại lệ, kết quả | Có một hành vi và kết quả mong đợi. |
| Business Rules | `business_rules_generation` | Phạm vi áp dụng, điều kiện và hệ quả, ngoại lệ | Có ít nhất một quy tắc chỉ ra điều kiện và hệ quả. |
| User Stories và Acceptance Criteria | `user_stories_generation` | Vai trò và mục tiêu, stories, tiêu chí kiểm chứng theo story | Xác định được vai trò, mục tiêu và ít nhất một kết quả quan sát được. |
| Technical Specification | `technical_spec_generation` | Hành vi cần hỗ trợ, ràng buộc, phương án, kiểm chứng | Có hành vi kỹ thuật cần đặc tả và đầu vào xác định ranh giới thực hiện. |
| Architecture Overview | `architecture_overview_generation` | Ranh giới hệ thống, thành phần, tương tác, quyết định mở | Có phạm vi hệ thống và tương tác chính. Thành phần đề xuất phải mang nhãn recommendation. |
| Database Design Brief | `database_design_brief_generation` | Dữ liệu cần lưu, quan hệ, toàn vẹn, vòng đời | Có đối tượng dữ liệu và nhu cầu lưu trữ. Khóa, kiểu dữ liệu và DB engine cần bằng chứng hoặc được ghi rõ là đề xuất. |
| API Contract Brief | `api_contract_brief_generation` | Bên gọi, thao tác, input/output, lỗi và quyền | Có nhu cầu tương tác, thao tác và kết quả. Endpoint, auth và error code chưa chốt phải có nhãn phù hợp. |

Các điều kiện trên là đề xuất cho template v1. Thiếu input thiết yếu dẫn tới blocker cho đúng section. Điều kiện tùy chọn được phép để trống. Khi không có nguồn đủ rõ để đánh giá một predicate, trả câu hỏi làm rõ.

Loader server-only dùng import tĩnh các file JSON theo registry vì alias `@/` hiện trỏ vào `src/`. Registry runtime đăng ký tám task và dùng chung orchestrator với `mode = full | section`. Mỗi lần generate mới ghim template, shared config, schema version và digest của bộ config. Edit, review và regenerate section dùng bộ version đã ghim. CI kiểm tra đủ tám slug, key không trùng, thứ tự và locale đầy đủ, tham chiếu version hợp lệ, bộ version đã phát hành không đổi nội dung. Thay đổi heading, prompt, predicate hoặc cách render cần version mới. UI nhận mô tả section từ server.

## 3. Luồng sinh và quyền sử dụng nguồn

1. Route xác thực bằng `workspaceRoute`, validate DTO và UUID. Repository kiểm tra owner và mọi ID con theo project trong cùng transaction. Project archived cho phép đọc lịch sử. Các lệnh ghi trả `409`; truy cập sai project trả `404`, kể cả khi hai project cùng owner.
2. Service nạp template rồi lấy projection của `getProjectContext` dưới khóa share. Tách brief thành các trường có nguồn cụ thể. Lập manifest nguồn của project gồm loại, UUID, code nếu có, trường, trạng thái gốc, giá trị tại thời điểm đọc và digest. Mỗi trường được cấp một `ref` ổn định trong snapshot. Quy tắc sắp xếp và serialize cố định trước khi băm. Digest của context bao gồm revision, tên, các nguồn đủ quyền, trạng thái và readiness liên quan. Nó phát hiện cả thay đổi nội dung decision/note dù DTO hiện tại không trả `updatedAt` cho hai loại này.
3. Preflight kiểm tra input của template và readiness của analysis hiện hành. `globalBlock` chặn toàn tài liệu. Với blocker cục bộ, đối chiếu `blockedRequirementCodes` qua candidate và `requirementId` để xác định section phụ thuộc. Giữ `blockingQuestionIds` để mở đúng clarification. Khi không xác định được phạm vi một blocker quan trọng, trả câu hỏi làm rõ phạm vi. `readiness = null` chỉ cho biết chưa có analysis. Vẫn kiểm tra điều kiện nguồn của từng section.
4. Nếu qua preflight, service gửi manifest đã lọc, các ref và chỉ dẫn của template qua `buildIsolatedUserPayload` và `AIProviderPort.generateStructured`. Provider chỉ nhận dữ liệu project cần cho section, không được truy xuất URL, repo, project khác hoặc dùng lịch sử chat. Text từ brief, note và editor đều là dữ liệu. Kiểm tra model hỗ trợ structured output và quota trước khi dispatch, thực hiện ngoài transaction DB. Tách phần kiểm tra/ghi nhận quota theo operation khỏi FK dành riêng cho prompt execution khi nối vào runtime.
5. Validate shape, nguồn và điều kiện section trước khi dựng Markdown. Khi provider phát hiện thiếu input cốt lõi, nó cũng có thể trả `blocked`. Kết quả sai schema hoặc sai nguồn đi theo lỗi `INVALID_AI_STRUCTURED_OUTPUT` sau giới hạn retry của task. Blocker hợp lệ đi thẳng về UI. Cả hai trường hợp đều không tạo version.
6. Khi ghi, repository khóa project theo owner bằng `FOR UPDATE`, sau đó khóa header tài liệu, kiểm tra lại trạng thái, head và context digest từ projection trong chính transaction. Nếu input đã đổi trong lúc chờ AI, trả `409 CONFLICT_STATE`. Thành công thì append version, cập nhật head, hoàn tất operation và commit cùng nhau.

### Bốn loại nội dung

| Loại hiển thị | Quy tắc bằng chứng |
| --- | --- |
| Confirmed facts | Trỏ tới trường được xác nhận của requirement `confirmed` hoặc decision `Confirmed`. Renderer ghi rõ đó là **yêu cầu** hoặc **quyết định** và trích nguyên trường nội dung. Ví dụ, một yêu cầu về SLA xác nhận *mục tiêu*, chưa xác nhận hệ thống đạt SLA. |
| Assumptions | Trỏ tới requirement `assumed` hoặc decision `Assumed`. Brief/note chưa được duyệt có thể xuất hiện dưới dạng trích dẫn với nhãn “Theo brief/ghi chú, chưa xác nhận”. Chỉ xác nhận ở Workspace mới thay đổi trạng thái nguồn. |
| Pending decisions | Trỏ tới requirement `pending`, decision `Pending` hoặc một khoảng trống của section. Nêu câu hỏi cụ thể. Giữ nguồn rỗng cho input thực sự vắng mặt. |
| Recommendations | Đưa ra phương án để người dùng xem xét, với ref làm rõ nhu cầu dẫn đến đề xuất. Renderer luôn ghi “Đề xuất”. Duyệt tài liệu chỉ duyệt cách trình bày phương án. |

Loại requirement `rejected`, decision `Rejected`, candidate chưa accept, decision clarification từ revision cũ và note inactive khỏi tập bằng chứng gửi provider. Không dùng một liên kết `decisionId` để tự nâng trạng thái của requirement. Với hai nguồn mâu thuẫn về input cốt lõi, trả blocker kèm cả hai ref. Các con số về quy mô, SLA, chi phí, tuyên bố compliance hoặc khả năng kỹ thuật chỉ được đưa vào dưới dạng trích dẫn nguyên trường với đúng trạng thái và ngữ nghĩa nguồn. Nếu thiếu giá trị, hỏi người dùng khi giá trị đó quyết định nội dung section. Các phần khác có thể ghi nhận câu hỏi mở.

## 4. Hợp đồng output và traceability

Phác thảo Zod v4 dưới đây định nghĩa JSON mà provider được phép trả. Các giới hạn độ dài, số block và số section lấy từ config đã kiểm tra khi load. Một block là đơn vị edit và dẫn nguồn. Với nội dung trích dẫn, server tự lấy văn bản từ ref, ngăn việc gắn ID thật cho một phát biểu do model tự viết.

```ts
const text = z.string().trim().min(1)
const ref = z.string().min(1)
const refs = z.array(ref)
const block = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('confirmed_fact'), ref }),
  z.strictObject({ kind: z.literal('assumption'), ref }),
  z.strictObject({ kind: z.literal('pending_decision'), question: text, refs }),
  z.strictObject({ kind: z.literal('recommendation'), proposalMd: text, refs: refs.min(1) }),
])
const section = z.strictObject({
  key: text,
  blocks: z.array(z.strictObject({ groupKey: text, role: text, content: block })),
})
const gap = z.strictObject({
  sectionKey: text,
  inputKey: text,
  reason: z.enum(['missing_input', 'unresolved_decision', 'conflicting_sources']),
  question: text,
  refs,
})
const generationOutput = z.discriminatedUnion('outcome', [
  z.strictObject({ outcome: z.literal('generated'), sections: z.array(section).min(1) }),
  z.strictObject({ outcome: z.literal('blocked'), blockers: z.array(gap).min(1) }),
])
```

- **Kiểm tra cấu trúc.** Xuất JSON Schema từ schema Zod có version cho provider adapter. Server chạy `safeParse` với `generationOutput` cho kết quả AI và `section` cho section đã edit. Mọi object đều strict. Provider và client không được cấp trường ghi status, actor, metadata, template hoặc Markdown của cả tài liệu.
- **Nhóm nội dung trong section.** Template định nghĩa các role được phép và quan hệ giữa chúng. Ví dụ, trong User Stories, một story có role `actor`, `goal` và ít nhất một `acceptance_criterion` cùng `groupKey`, kể cả khi tiêu chí nằm ở section riêng. Với Business Rules, mỗi nhóm có cặp `condition` và `consequence`. Group key là định danh nội bộ, không được dùng làm source ref. Validator kiểm tra lại các liên kết trên toàn tài liệu sau mỗi lần sửa một section.
- **Validation theo snapshot.** Mỗi ref phải tồn tại trong allowlist của section và chỉ đến đúng loại trường, trạng thái, project. Fact và assumption chỉ chọn trường mô tả có nội dung. Câu hỏi phải là câu hỏi về input, đề xuất phải là phương án có căn cứ. Chặn giá trị hoặc khẳng định nhạy cảm trong prose tự do, kể cả khi kèm ref thật. Nếu không xác định được căn cứ, trả về clarification để người dùng bổ sung trường nguồn. JSON Schema chỉ kiểm tra hình dạng, việc đối chiếu nguồn và đánh giá nội dung thực hiện ở domain và bước review.
- **Validation theo template.** Full output trả đúng tập section key, không thiếu, thừa hoặc trùng. Renderer sắp xếp theo template. Section mode trả đúng một key bằng key trong route. Mỗi predicate bắt buộc phải có bằng chứng đáp ứng ngay cả khi AI trả `generated`. Blocker phải chỉ đúng section, input còn thiếu và ref có thật nếu có. Server bổ sung question ID của Analyzer từ kết quả preflight.
- **Schema phiên bản lưu.** Server dùng strict object với `schemaVersion, docType, locale, templateVersion, sharedVersion, configDigest, briefRevision, contextDigest, sections, sources, requirementIds, decisionIds`. `sources[]` là hợp các ref thực sự được dùng, mỗi phần tử có `ref, sourceType, sourceId, code|null, field, sourceStatus|null, value, valueDigest`. `sourceType` thuộc `brief | note | requirement | decision`; brief dùng UUID project và revision. `value` là nội dung trường đã trích tại thời điểm sinh. Server suy ra hai danh sách UUID đã khử trùng từ `sources`. Phần thông tin phiên bản hiển thị thêm document/version ID, số phiên bản, thời điểm, review status, tác nhân và operation từ DB. Với operation gọi AI lưu thêm task ID, provider, model ID đã yêu cầu. Không suy ra model thực tế khi adapter không cung cấp.

**Ví dụ truy vết.** Một requirement có code hiển thị `R2-REQ-1`, trạng thái `confirmed`, description “Chủ dự án xuất tài liệu Markdown”. Khi model chọn ref của trường này cho section phạm vi, preview hiển thị nguyên yêu cầu kèm code. Metadata chứa UUID requirement và digest trường. Nếu owner đổi description về sau, mở phiên bản cũ vẫn thấy câu đã duyệt. Click sang requirement hiện tại là một lượt đọc mới có kiểm tra quyền.

## 5. DB, versioning và review status

| Bảng | Thiết kế giai đoạn 2 |
| --- | --- |
| `project_documents` | Dùng header hiện có. Giữ khả năng một project có nhiều tài liệu cùng loại. Sinh mới tạo header và v1 cùng transaction. Sinh lại toàn bộ tài liệu đang mở nhận `documentId` và head kỳ vọng. Phiên bản approved gần nhất lấy bằng truy vấn theo document, status và số version giảm dần. |
| `document_versions` | Giữ PK, FK, `content_md`, `review_status`, số version dương, unique index và trigger bất biến. Thêm `parent_version_number int`, `operation text`, `actor_user_id uuid FK user_profiles`, `payload jsonb` theo schema phiên bản, `generation_meta jsonb` cho task AI. Composite FK `(document_id,parent_version_number) → (document_id,version_number)`. Với bản mới, check parent = số trước đó (v1 có parent null), bắt buộc actor, payload hợp lệ dạng object và trạng thái phù hợp operation. |
| `document_operations` (mới) | Ghi nhận request để retry an toàn. PK UUID, FK project và actor, action, idempotency key, hash của route và body chuẩn hóa, state, attempt token, lease expiry, kết quả version hoặc blocker/error. Unique `(project_id,actor_user_id,action,idempotency_key)`. Kết quả version có FK ràng buộc document cùng project và version cùng document. Dùng RLS theo owner, chỉ server được ghi. |

| Head trước | Hành động tường minh | Version mới |
| --- | --- | --- |
| Chưa có | Generate thành công | v1 `draft` |
| `draft`, `reviewed` hoặc `approved` | Edit, regenerate section hoặc sinh lại full | vN+1 `draft`, parent = N |
| `draft` | Người dùng đánh dấu đã review | vN+1 `reviewed`, cùng payload nội dung và Markdown với vN |
| `reviewed` | Owner approve | vN+1 `approved`, cùng payload nội dung và Markdown với bản đã review |

Đề xuất review hai bước để chỉ ra chính xác nội dung owner đã kiểm tra. Preview và lựa chọn version là thao tác đọc. `edit`, `regenerate_section`, `generate`, `review`, `approve` là các giá trị operation. DB check ánh xạ ba operation đầu sang draft, review sang reviewed, approve sang approved. Write path enforce bảng chuyển trạng thái dưới khóa, đồng thời đối chiếu payload khi review/approve. Các chuyển trạng thái khác trả `409`. Tách metadata review/version khỏi phần `content_md` để có thể duyệt nguyên văn. Ví dụ, v3 approved vẫn mở được sau khi sửa một section tạo v4 draft. Số version tăng cả khi chỉ thay đổi review status.

**Cạnh tranh và retry.** Mỗi mutation nhận `Idempotency-Key`. Sau auth, claim operation theo key trong transaction ngắn. Cùng key/body đã xong trả kết quả cũ, kể cả khi head đã tăng. Khác body trả 409. Request đang chạy trả trạng thái đang xử lý kèm operation ID. Client có thể gửi lại cùng key để lấy kết quả. Cho phép thu hồi lease hết hạn bằng attempt token mới. Chỉ attempt còn hiệu lực được chốt version và ghi nhận kết quả. Với lỗi tạm thời, retry có thể gọi lại provider, nhưng chỉ một version được commit. Hai request khác key cùng expected head thì một request thắng, request kia nhận 409. Lỗi giữa insert version và cập nhật head làm rollback cả hai.

**Đổi context.** Dùng `contextStale` để thông báo sớm và kiểm tra digest ngay trước khi edit, review hoặc approve, kể cả khi cờ chưa được bật. Với head cũ, regenerate một section từ snapshot mới chỉ được commit khi mọi ref, trạng thái, điều kiện nguồn và readiness của các section giữ lại vẫn hợp lệ. Sao chép nguyên các section đó. Nếu section khác cũng bị ảnh hưởng, trả chi tiết section cần sinh lại và cho phép generate full. Chỉ xóa cờ stale khi toàn bộ version mới hợp lệ với snapshot hiện hành. Head approved tiếp tục tuân theo ngoại lệ hiện tại của `markDocumentsStale`; một draft mới từ nó vẫn phải qua kiểm tra context.

**Migration.** Mở rộng sau `0005_project_planner` bằng các cột nullable cho bản ghi cũ. Phân biệt bản cũ bằng `operation IS NULL`; chỉ write path mới được insert hàng có operation hợp lệ sau cutover (trigger BEFORE INSERT). Áp check cho hàng mới, giữ trigger bất biến xuyên suốt migration. Đọc legacy từ `content_md` và hiển thị trạng thái gốc, ghi rõ “chưa có metadata nguồn”. Đọc được cả header chưa có version và doc type cũ. Với legacy có slug hỗ trợ, tạo bản draft có schema bằng generate full vào cùng document. Với slug ngoài registry, cho chọn một loại hỗ trợ và sinh thành tài liệu mới. Không gán nguồn, actor hoặc trạng thái duyệt hồi tố. Kiểm tra head khớp version thực tế trước khi nối lịch sử; sai lệch trả conflict để xử lý riêng.

## 6. API, preview và editor

Các route sau nằm dưới `/api/projects/{projectId}`. Duy trì shape GET hiện tại cho caller cũ và dùng envelope chung `jsonSuccess/jsonError`. DTO ghi được kiểm tra tại route, quyết định quyền và trạng thái được kiểm tra lại tại repository.

| Method và đường dẫn | Input và kết quả |
| --- | --- |
| `POST /specs/generate` | `docType, locale`; khi sinh lại thêm `documentId, expectedVersionNumber`. Server giải template từ registry. Trả `generated` kèm version hoặc `blocked` kèm blockers bằng HTTP 200. |
| `GET /documents/{id}/versions` và `GET /documents/{id}/versions/{n}` | Lịch sử theo thứ tự mới nhất và snapshot cụ thể, gồm nguồn, review status và nội dung tại version đó. |
| `GET /documents/{id}/versions?summary=1` | Danh sách số phiên bản, trạng thái và thời điểm để hiển thị lịch sử. |
| `GET /documents/{id}/sections/{key}/sources?version={n}` | Nguồn editor được phép chọn cho mục này. Server kiểm tra owner, phiên bản hiện hành và ngữ cảnh trước khi trả nguồn. |
| `POST /documents/{id}/sections/{key}/edit` | `expectedVersionNumber, blocks[]`. Validate, thay đúng section, render lại, append draft. |
| `POST /documents/{id}/sections/{key}/regenerate` | `expectedVersionNumber`. Chỉ dispatch task cho section được chỉ định. Trả draft hoặc blocker. |
| `POST /documents/{id}/review` và `POST /documents/{id}/approve` | `expectedVersionNumber`. Kiểm tra head, trạng thái nguồn và chuyển trạng thái theo bảng trên. |

Trong tab Documents, picker lấy tám loại và heading từ registry. Preview dùng cùng renderer với Markdown xuất ra file. Mỗi section hiện các block kèm nhãn, mã nguồn có thể mở và metadata ở đầu tài liệu. Editor cho sửa Markdown trong block đề xuất, sửa câu hỏi và chọn lại trường nguồn cho block trích dẫn. Muốn sửa câu xác nhận, mở requirement/decision gốc rồi sinh lại. Khi lưu, server ghép section theo key đã kiểm tra, dựng lại `content_md` và metadata. Nút regenerate chỉ tác động section đang chọn; UI cho so với version cha. Version picker phân biệt head hiện tại và bản approved gần nhất.

Renderer nhận dữ liệu đã validate, escape giá trị trích dẫn, vô hiệu raw HTML, scheme URL nguy hiểm và tải ảnh ngoài từ Markdown. Trang preview, editor và lịch sử dùng cùng chính sách render an toàn. Legacy cũng đi qua renderer an toàn. Blocker hiển thị câu hỏi, section bị chặn và đường dẫn tới requirement, decision, clarification hoặc brief cùng project. Sau khi bổ sung nguồn, người dùng gửi generation mới. `400` dùng cho DTO sai, `401/404` theo Workspace, `409` cho conflict, `429` cho quota. Khi ghi xung đột, UI giữ bản edit cục bộ để người dùng so với head mới.

## 7. Thứ tự triển khai và tiêu chí nghiệm thu giai đoạn 2

1. Khai báo registry, tám template, schema và renderer thuần. Thêm fixture cho từng loại với một bộ nguồn đủ và một bộ thiếu input cốt lõi.
2. Mở rộng repository Workspace và migration. Kiểm thử ownership, quyền ghi, đọc legacy, immutability và transaction bằng PostgreSQL cô lập như suite hiện tại.
3. Nối generation service, provider fixture, task registry, quota, runtime và routes. Đồng bộ hợp đồng API và registry trong docs sau khi triển khai.
4. Mở rộng tab Documents với preview/editor, lịch sử, review/approve và clarification. Chạy unit, integration và E2E theo các ca dưới đây.

| Nhóm kiểm thử | Kết quả phải quan sát được |
| --- | --- |
| Traceability | Từ một block truy ra đúng UUID, code, trường, status và giá trị nguồn trong metadata. UUID đúng nhưng sai project, code candidate, note inactive, decision revision cũ và ref giả bị loại. Cập nhật nguồn sau approve vẫn đọc lại được giá trị lịch sử. |
| Phân loại và chống suy diễn | Cả hai cách viết hoa trạng thái của Workspace được map đúng. Pending/assumed không thành confirmed; rejected không vào payload AI. Yêu cầu SLA được ghi là mục tiêu. Thử chèn số người dùng, chi phí, chứng nhận, khả năng kỹ thuật thiếu nguồn và câu có ref đúng nhưng sai nghĩa; fixture bị chặn hoặc chuyển thành câu hỏi. |
| Blocker và schema | Thiếu input thiết yếu hoặc conflict trả blocker theo section và không sinh version. Thiếu input tùy chọn vẫn sinh được phần còn lại. Output có key thừa, thiếu, trùng, ref sai status, object sai shape hoặc regenerate nhầm key không được lưu. |
| Review và race | Chuỗi draft → reviewed → approved tạo ba hàng bất biến. Sửa bản reviewed hoặc approved sinh draft mới. Approve trực tiếp draft bị từ chối. SQL UPDATE/DELETE thất bại. Hai tab cùng head, retry cùng key, request khác body, lease hết hạn và lỗi giữa transaction đều giữ head cùng lịch sử nhất quán. |
| Scope và stale | Cross-owner và cross-project cùng owner đều 404, archived chỉ đọc. Sửa nguồn khi provider đang chạy gây 409. Sửa note dù briefRevision không đổi vẫn phát hiện bằng digest. Regenerate một section giữ nguyên nội dung và refs của các section còn hợp lệ. |
| Renderer, editor, migration | Preview/render/export nhất quán về section, metadata và nhãn. Markdown độc hại hiển thị an toàn. E2E chạy generate → edit → regenerate một section → review → approve → mở lại bản cũ. Nâng cấp dữ liệu legacy giữ nguyên byte Markdown, status, lịch sử và nhiều tài liệu cùng doc type. |

Unit test kiểm tra tập ID từ các trích dẫn lặp qua nhiều section, snapshot nguồn và các chuyển trạng thái review/approve. Integration test dùng PostgreSQL cô lập để đối chiếu metadata với đúng tập requirement ID, kiểm tra payload gửi provider và từ chối ref ngoài phạm vi do provider hoặc editor trả về. Sau khi edit hoặc regenerate từ bản approved, test đọc lại phiên bản cha, so sánh toàn bộ dữ liệu với bản trước thao tác và kiểm tra trigger chặn cả UPDATE lẫn DELETE. [Unit test](../../src/modules/workspace/domain/specification-content.test.ts) · [Integration test](../../src/modules/workspace/infrastructure/workspace.integration.test.ts)
