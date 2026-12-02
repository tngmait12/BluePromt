# Business Value & Success Metrics — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Lưu ý dữ liệu**: Tài liệu này **không sử dụng hoặc bịa đặt số liệu thị trường bên ngoài**. Mọi ngưỡng mục tiêu (target thresholds) dưới đây là giả định vận hành ban đầu (`Assumed`) để làm mốc theo dõi nội bộ và sẽ được hiệu chỉnh bằng dữ liệu telemetry thực tế sau khi ra mắt MVP.

---

## 1. Mục tiêu và Phạm vi

### Mục tiêu
Xác định giá trị kinh doanh/sản phẩm mà PromptForge mang lại và thiết lập hệ thống chỉ số đo lường thành công (Success Metrics) có thể thu thập trực tiếp từ dữ liệu vận hành trong ứng dụng.

### Phạm vi
Áp dụng cho Prompt Studio và Development Workspace ở giai đoạn MVP V1.0 và V1.1.

---

## 2. Giá trị Sản phẩm (Business Value)

| Nhóm hưởng lợi | Giá trị cốt lõi mang lại | Cơ chế tạo giá trị trong PromptForge |
| --- | --- | --- |
| **General Users** | Giảm rào cản tiếp cận AI chất lượng cao; biến ý tưởng mơ hồ thành yêu cầu rõ ràng. | `general` mode đơn giản, Requirement Analyzer chỉ ra thiếu sót, Clarification gợi ý sẵn lựa chọn. |
| **Technical Users** | Tiết kiệm thời gian lặp prompt, kiểm soát chất lượng và ngữ cảnh xuyên suốt dự án. | Versioning bất biến, đánh giá theo rubric, multi-provider execution, Decision Log & Context Snapshots. |
| **Tổ chức / Sản phẩm** | Tăng tỷ lệ người dùng quay lại làm việc dài hạn nhờ dữ liệu tích lũy (Library + Project Context), đồng thời kiểm soát được chi phí AI. | Prompt Library, Project Workspace và tầng AI Provider Manager có quota/usage tracking. |

---

## 3. Hệ thống Chỉ số Đo lường (Metrics Framework)

### 3.1 North Star Metric (Giả định — `Assumed`)
- **Weekly Active Validated Runs (WAVR)**: Số lượng người dùng hoạt động hàng tuần hoàn thành ít nhất một chu trình có giá trị (hoặc **Save + Execute một PromptVersion**, hoặc **Hoàn tất Clarification + Generate PRD/Phase Prompt**).
- *Lý do chọn*: Phản ánh đúng giá trị thực của PromptForge là kết hợp tạo/tối ưu và thực thi/triển khai, thay vì chỉ đếm lượt truy cập thụ động.

### 3.2 Nhóm chỉ số sản phẩm & kỹ thuật

| Nhóm | Tên chỉ số | Định nghĩa / Công thức đo | Nguồn dữ liệu | Ngưỡng mục tiêu ban đầu (`Assumed`) |
| --- | --- | --- | --- | --- |
| **Activation** | Time-to-First-Execution (TTFE) | Thời gian trung vị từ lúc đăng ký thành công đến lần `Execute Prompt` thành công đầu tiên. | `auth` + `execution_runs` | < 5 phút |
| **Activation** | First-Session Save Rate | `%` user mới lưu ít nhất 1 `PromptVersion` hoặc 1 `Project` trong phiên đầu tiên. | `prompts` / `projects` | >= 40% |
| **Prompt Quality** | Optimization Adoption Rate | `%` lượt `Analyze/Optimize` được user chọn áp dụng hoặc lưu thành version mới. | `prompt_versions.source_type` | >= 50% |
| **Multi-provider** | Multi-Provider Usage Share | `%` user thực thi trên >= 2 providers khác nhau trong vòng 14 ngày. | `execution_runs.provider` | >= 25% |
| **Workspace** | Clarification Completion Rate | `%` câu hỏi `Pending` được user trả lời (`Confirmed`/`Assumed`/`Rejected`) trong một Project. | `decision_records.status` | >= 60% |
| **Workspace (V1.1)** | Phase Progression Rate | `%` Project đi qua >= 2 phase có approval hợp lệ. | `workflow_phases.approval_status` | >= 35% |
| **Reliability** | Execution Success Rate | `(số execution_runs succeeded) / (tổng số execution_runs)` loại trừ lỗi input user. | `execution_runs.status` | >= 98% |
| **Reliability** | Normalized Error Visibility | `%` lỗi AI được ánh xạ thành `NormalizedAIError` có mã lỗi rõ ràng (không crash UI). | Server error logs | 100% |
| **Cost & Security** | Zero Secret Exposure & AuthZ Pass Rate | Số sự cố lộ secret ở client/log = 0; tỷ lệ test AuthZ cross-user pass = 100%. | CI security/AuthZ tests | 0 sự cố / 100% pass |

---

## 4. Yêu cầu Telemetry & Quyền riêng tư

1. **Nguyên tắc tối thiểu dữ liệu**: Chỉ thu thập event cần thiết (`prompt_analyzed`, `prompt_optimized`, `prompt_executed`, `project_created`, `clarification_answered`, `prd_generated`, `export_triggered`).
2. **Không ghi secret hoặc nội dung nhạy cảm vào analytics logs**: Tuyệt đối không gửi API keys, nội dung prompt thô hoặc dữ liệu cá nhân (PII) vào event tracking bên thứ ba; chỉ dùng ID tham chiếu, `task_type`, `provider`, `model`, `token_count`, `latency_ms` và `status`.
