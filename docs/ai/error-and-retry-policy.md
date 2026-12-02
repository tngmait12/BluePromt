# Error & Retry Policy — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [provider-adapter-contract.md](file:///d:/Project/BluePromt/docs/ai/provider-adapter-contract.md), [error-and-edge-cases.md](file:///d:/Project/BluePromt/docs/requirements/error-and-edge-cases.md)

---

## 1. Phân loại Lỗi Retryable vs Non-Retryable

| Normalized Error Code | Nguyên nhân từ Provider / System | Retryable? | Chiến lược xử lý |
| --- | --- | --- | --- |
| `PROVIDER_RATE_LIMIT` (`429`) | Quá RPM/TPM từ OpenAI/Anthropic/Gemini | **Có** (chỉ cho task structured nhẹ; *không* tự retry `prompt_execution`) | Backoff có jitter (nếu cấu hình cho phép), hoặc báo user chọn provider khác. |
| `PROVIDER_TIMEOUT` | Hết thời gian chờ phản hồi | **Có** (tối đa 1 lần nếu chưa nhận chunk nào) | Nếu đang stream dở, **không tự retry** để tránh nhân đôi output/chi phí; đánh dấu `failed` để user quyết định. |
| `PROVIDER_UNAVAILABLE` (`502`/`503`) | Lỗi tạm thời phía hạ tầng vendor | **Có** | Exponential backoff tối đa `maxRetries` của task. |
| `INVALID_AI_STRUCTURED_OUTPUT` | Output không parse được JSON hoặc fail Zod | **Có** (với structured tasks) | Thử lại tối đa 1–2 lần theo `task.retryPolicy`; nếu vẫn lỗi, trả `502` và không lưu DB. |
| `PROVIDER_AUTH_ERROR` (`401`/`403`) | API key server sai hoặc hết hạn | **Không** | Chặn retry ngay; log cảnh báo vận hành mức Critical (không in key). |
| `CONTEXT_LENGTH_EXCEEDED` | Input + output vượt `maxContextTokens` | **Không** | Chặn retry; báo user rút gọn ngữ cảnh hoặc chọn model có context lớn hơn. |
| `MODEL_CAPABILITY_MISMATCH` | Model không hỗ trợ structured output / tính năng yêu cầu | **Không** | Chặn retry; gợi ý model tương thích. |
| `CONTENT_FILTERED` | Bị bộ lọc an toàn của provider từ chối | **Không** | Chặn retry; thông báo trung tính cho user. |
| `QUOTA_EXCEEDED` | User vượt giới hạn sử dụng PromptForge | **Không** | Chặn từ `QuotaGuard` trước khi gọi provider (`429`). |

---

## 2. Nguyên tắc Chống Retry Vô hạn & Nhân đôi Chi phí

1. **Giới hạn cứng (`Hard Cap`)**: Không có task nào được phép `maxRetries > 2`.
2. **Không tự retry sau khi Stream đã bắt đầu**: Với `prompt_execution` (`FLOW-F`), một khi đã có token stream hoặc đã ghi nhận chi phí một phần, tuyệt đối không tự động retry ngầm. Người dùng tự nhấn nút **Retry** (tạo `prompt_executions` mới độc lập).
3. **Respect `AbortSignal`**: Khi user nhấn Cancel hoặc client ngắt kết nối, hủy mọi retry pending ngay lập tức.
4. **Circuit Breaker mức nhẹ *(Assumed cho V1.1)***: Nếu một provider trả `5xx` liên tiếp trong cửa sổ ngắn, gắn cờ cảnh báo trên UI để user ưu tiên chọn provider còn lại.
5. **Log Hygiene**: Mọi log lỗi chỉ ghi `normalizedErrorCode`, `httpStatus`, `provider`, `modelId`, `requestId`, `latencyMs` — **tuyệt đối không** ghi raw headers, API keys, hoặc toàn bộ prompt payload nhạy cảm.
