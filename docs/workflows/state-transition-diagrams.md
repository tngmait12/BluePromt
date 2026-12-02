# State Transition Diagrams — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Trạng thái `prompt_executions` (`FLOW-F`)

```mermaid
stateDiagram-v2
    [*] --> pending: POST /execute (Quota & AuthZ OK)
    pending --> succeeded: Stream/Response completed
    pending --> failed: Provider error / Timeout / Invalid output
    pending --> cancelled: Client abort / POST /cancel (save partial output)
    succeeded --> [*]
    failed --> [*]
    cancelled --> [*]
```

---

## 2. Trạng thái `project_decisions` (`FLOW-D`, `FLOW-H`, `FLOW-K`)

```mermaid
stateDiagram-v2
    [*] --> Pending: Câu hỏi clarification mới
    Pending --> Confirmed: User xác nhận tường minh
    Pending --> Assumed: User chấp nhận gợi ý tạm
    Pending --> Rejected: User từ chối
    Assumed --> Confirmed: User xác nhận tường minh sau đó
    Assumed --> Rejected: User bác bỏ giả định
    Confirmed --> Assumed: User hạ cấp cần rà soát lại
    Confirmed --> Rejected: User thay đổi quyết định
    note right of Assumed: Không bao giờ tự động chuyển sang Confirmed (BR-001)
```

---

## 3. Trạng thái `project_phases` & Approval Gate (`FLOW-J` — V1.1)

```mermaid
stateDiagram-v2
    [*] --> pending: Roadmap generated (DAG valid)
    pending --> in_progress: Prerequisites approved & Phase prompt generated
    in_progress --> changes_requested: User rejects output / requests revision
    changes_requested --> in_progress: Re-generate / Re-execute phase prompt
    in_progress --> approved: User explicitly approves AND all prerequisites approved (BR-002)
    approved --> [*]
```
