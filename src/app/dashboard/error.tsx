'use client';

import { Button } from '@/components/ui/button';

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Đã xảy ra lỗi khi tải Dashboard</h1>
      <p className="text-sm text-muted-foreground">
        Hệ thống không thể hiển thị trang này lúc này. Vui lòng thử lại.
      </p>
      <Button type="button" onClick={reset}>
        Tải lại
      </Button>
    </main>
  );
}
