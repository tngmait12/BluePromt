'use client';

import { Button } from '@/components/ui/button';

export default function ProjectsError({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <p role="alert">Không tải được dữ liệu dự án.</p>
      <Button onClick={reset} variant="outline">
        Thử lại
      </Button>
    </div>
  );
}
