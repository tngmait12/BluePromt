# Migration Strategy — PromptForge

- **Phiên bản tài liệu**: 1.0.0
- **Ngày cập nhật**: 2026-12-01
- **Tham chiếu**: [compatibility-matrix.md](file:///d:/Project/BluePromt/docs/architecture/compatibility-matrix.md), [deployment-topology.md](file:///d:/Project/BluePromt/docs/architecture/deployment-topology.md)

---

## 1. Công cụ & Kết nối

- **Schema & Migration Generator**: `drizzle-kit generate` từ schema TypeScript trong `src/infrastructure/db/schema/*.ts`.
- **Migration Runner**: `drizzle-kit migrate` chạy qua `DIRECT_URL` (port `5432` Direct/Session Pooler của Supabase) để tránh hạn chế của Transaction Pooler trong quá trình chạy DDL.
- **App Runtime Connection**: Dùng `DATABASE_URL` (port `6543` Transaction Pooler) với `{ prepare: false }` trong `postgres.js`.

---

## 2. Quản lý RLS Policies, Triggers & Seed Data

1. **RLS & Custom SQL Triggers**:
   - Drizzle ORM quản lý bảng, cột, FK, unique và indexes.
   - Các lệnh `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, `CREATE POLICY ...`, và trigger chống sửa `prompt_versions`/`decision_history` hoặc kiểm tra DAG/cross-project được đưa vào **custom SQL migration** (tạo qua `drizzle-kit generate --custom` hoặc bổ sung có kiểm soát trong thư mục `drizzle/`).
2. **Catalog Seed Data**:
   - Dữ liệu catalog ban đầu (`ai_providers`, `ai_models`, `ai_model_capabilities`, `ai_task_configs`) được quản lý bằng idempotent seed script (`ON CONFLICT DO UPDATE / DO NOTHING`), không chứa bất kỳ API key nào.

---

## 3. Quy trình Thay đổi Schema An toàn (Reviewable Migrations)

1. **Không sửa schema Production thủ công** trên Supabase Dashboard SQL Editor.
2. **Expand-and-Contract Pattern**: Khi đổi tên/kiểu cột trên dữ liệu đang chạy, thêm cột mới (nullable) → backfill → chuyển code đọc/ghi → xóa cột cũ ở release sau.
3. **Review Gate**: Mọi migration PR phải được kiểm tra:
   - Có ảnh hưởng tới tính bất biến của `prompt_versions`, `context_snapshots`, `decision_history` không?
   - Bảng mới tạo đã bật RLS và có đủ policy theo `rls-policy-matrix.md` chưa?
   - Đã có index cho khóa ngoại và truy vấn theo `user_id` / `project_id` chưa?
4. **Kiểm chứng trên Dev/Staging**: Chạy migration trên DB dev/staging và chạy full test suite (`vitest` + `playwright`) trước khi áp dụng lên Production.
