# API Error Catalog — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [error-and-edge-cases.md](file:///d:/Project/BluePromt/docs/requirements/error-and-edge-cases.md), [error-and-retry-policy.md](file:///d:/Project/BluePromt/docs/ai/error-and-retry-policy.md)

---

## 1. Error Response Schema chuẩn

```json
{
  "ok": false,
  "requestId": "550e8400-e29b-41d4-a716-446655440000",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Thông báo an toàn hướng người dùng",
    "retryable": false,
    "details": [
      { "field": "content", "issue": "Required" }
    ]
  }
}
```

---

## 2. Danh mục Mã lỗi API

| `error.code` | HTTP | `retryable` | Ý nghĩa & Cách xử lý Client |
| --- | --- | --- | --- |
| `AUTH_REQUIRED` | `401` | `false` | Session thiếu hoặc hết hạn. Giữ draft ở client state và mở re-auth. |
| `FORBIDDEN_RESOURCE` | `403` | `false` | User không sở hữu tài nguyên hoặc không đủ quyền. |
| `RESOURCE_NOT_FOUND` | `404` | `false` | Tài nguyên không tồn tại hoặc nằm ngoài phạm vi sở hữu. |
| `VALIDATION_ERROR` | `400` | `false` | Request body/query/params không khớp Zod schema. Hiển thị `details[]` theo field. |
| `INVALID_DEPENDENCY_CYCLE` | `400` | `false` | Phát hiện chu trình phụ thuộc trong `phase_dependencies`. |
| `CONFLICT_STATE` | `409` | `false` | Xung đột trạng thái (ví dụ trùng `Idempotency-Key` với payload khác, hoặc version conflict). |
| `PREREQUISITE_NOT_MET` | `409` | `false` | Thử approve phase khi prerequisite chưa `approved` (`BR-002`). |
| `MODEL_CAPABILITY_MISMATCH` | `422` | `false` | Model không hỗ trợ structured output / vượt `maxContextTokens`. |
| `QUOTA_EXCEEDED` | `429` | `false` | User đạt giới hạn request/token. Hiển thị thời điểm `resetAt`. |
| `PROVIDER_RATE_LIMIT` | `429` | `true` | Rate limit từ OpenAI/Anthropic/Gemini. Gợi ý thử lại sau hoặc đổi provider. |
| `INVALID_AI_STRUCTURED_OUTPUT` | `502` | `true` | AI output không pass Zod validation sau retry. |
| `PROVIDER_UNAVAILABLE` | `502` | `true` | Vendor AI lỗi 5xx hoặc mất kết nối. |
| `PROVIDER_TIMEOUT` | `504` | `true` | Vendor AI phản hồi quá timeout. |
| `INTERNAL_ERROR` | `500` | `false` | Lỗi hệ thống không mong muốn (không trả stack trace hay secret). |
