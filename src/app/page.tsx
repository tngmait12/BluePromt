import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <main id="main-content" className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-12">
      <header className="flex items-center justify-between border-b pb-4">
        <span className="text-lg font-semibold tracking-tight">PromptForge</span>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" asChild>
            <a href="/api/health">API Health</a>
          </Button>
        </div>
      </header>

      <section className="flex flex-1 flex-col justify-center gap-6 py-16">
        <div className="space-y-4">
          <p className="text-sm font-medium text-muted-foreground">
            AI Prompt Engineering &amp; Development Workspace
          </p>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
            Thiết kế, kiểm chứng và thực thi prompt có cấu trúc.
          </h1>
          <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
            Kết hợp Prompt Studio (phân tích, tối ưu, quản lý phiên bản bất biến và thực thi đa
            provider) cùng Development Workspace cho ý tưởng phần mềm.
          </p>
        </div>

        <div className="grid gap-4 pt-4 sm:grid-cols-2">
          <div className="rounded-lg border bg-card p-6">
            <h2 className="text-base font-semibold">Prompt Studio</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Phát hiện điểm mơ hồ, làm rõ yêu cầu, tối ưu prompt có biến số và thực thi trên
              OpenAI, Anthropic, Gemini.
            </p>
          </div>
          <div className="rounded-lg border bg-card p-6">
            <h2 className="text-base font-semibold">Development Workspace</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Chuyển hóa Project Brief thành Requirements, Decision Log và đặc tả PRD nhất quán.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
