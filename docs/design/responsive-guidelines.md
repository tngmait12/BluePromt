# Responsive Guidelines — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01

---

## 1. Breakpoints chuẩn (Tailwind CSS v4)

- **Mobile**: `< 768px` (base / `sm`)
- **Tablet**: `768px – 1279px` (`md` / `lg`)
- **Desktop**: `>= 1280px` (`xl` / `2xl`)

---

## 2. Quy tắc Bố cục theo Thiết bị

| Màn hình | Desktop (`>= 1280px`) | Tablet (`768px – 1279px`) | Mobile (`< 768px`) |
| --- | --- | --- | --- |
| **App Shell** | Sidebar cố định (có thể thu gọn) + Main Content | Collapsible Sidebar (overlay/rail) | Topbar + Slide-out Navigation Drawer (`Sheet`) |
| **Prompt Studio (`SCR-05`)** | 3-pane (Advanced) hoặc Stepper (Guided) | 2-pane + Sheet Drawer cho Analysis/Clarify | **Không ép nhiều cột**: Chuyển thành 4 Tabs (`Input` \| `Analyze` \| `Prompt` \| `Run`) hoặc Step Flow |
| **Version Compare (`SCR-06`)** | Version list trái + Side-by-side Diff | Unified Diff + Drawer chọn version | Unified Diff + Dropdown chọn 2 version |
| **Requirements & Clarify (`SCR-12`)** | 2 cột (Requirements \| Clarification) | 2 cột thu gọn hoặc Tabs | 2 Tabs (`Requirements` \| `Clarification`) |
| **Spec Editor (`SCR-13`)** | Split Editor \| Preview | Split hoặc Toggle | Toggle Tab (`Edit` \| `Preview`) |
| **Roadmap & Phase (`SCR-15`, `SCR-16`)** | Board / 2 cột (Deps \| Prompt & Approval) | Stacked sections | Ordered list + Tabs (`Deps & DoD` \| `Prompt` \| `Approval`) |

---

## 3. Quy tắc Chạm & Tương tác Mobile

- Kích thước vùng chạm tối thiểu `44x44px` cho nút chính (`Execute`, `Save`, `Approve`).
- Bảng dữ liệu rộng (`Library`, `Decisions Log`, `Usage`) tự động chuyển sang **Card List** trên mobile để tránh cuộn ngang khó chịu.
