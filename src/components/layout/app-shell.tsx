'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  FolderKanban,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { cn } from '@/shared/utils/cn';
import { ModeToggleSwitch, type ExperienceMode } from './mode-toggle-switch';
import { PRIMARY_NAV_ITEMS, type NavItemConfig } from './nav-items';

interface AppShellProps {
  userEmail: string;
  displayName: string | null;
  experienceMode: ExperienceMode;
  workspaceContext?: string;
  children: React.ReactNode;
}

const NAV_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  studio: Sparkles,
  library: Library,
  executions: History,
  projects: FolderKanban,
  settings: Settings,
};

function SidebarNavList({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Điều hướng chính" className="flex flex-col gap-1">
      {PRIMARY_NAV_ITEMS.map((item: NavItemConfig) => {
        const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

        if (!item.implemented) {
          return (
            <button
              key={item.id}
              type="button"
              disabled
              aria-disabled="true"
              title={`${item.label} sẽ khả dụng ở ${item.statusLabel ?? 'phiên bản sau'}`}
              className="flex w-full cursor-not-allowed items-center justify-between rounded-md px-3 py-2 text-left text-sm text-muted-foreground/60"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {item.statusLabel ? (
                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                  {item.statusLabel}
                </Badge>
              ) : null}
            </button>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              isActive
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  userEmail,
  displayName,
  experienceMode,
  workspaceContext = 'Personal Workspace',
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error('Logout failed');
      }
      toast.success('Đã đăng xuất.');
      router.push('/auth');
      router.refresh();
    } catch {
      toast.error('Không thể đăng xuất lúc này.');
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-14 items-center border-b px-4">
          <Link
            href="/dashboard"
            className="text-base font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            PromptForge
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNavList pathname={pathname} />
        </div>
        <div className="border-t p-3">
          <div className="rounded-md bg-muted/60 px-3 py-2 text-xs">
            <p className="truncate font-medium">{displayName || userEmail}</p>
            <p className="truncate text-muted-foreground">{userEmail}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="mt-2 w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen} title="PromptForge">
        <SidebarNavList pathname={pathname} onNavigate={() => setMobileOpen(false)} />
        <div className="mt-6 border-t pt-4">
          <p className="truncate text-xs font-medium">{displayName || userEmail}</p>
          <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="mt-3 w-full justify-start gap-2"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Đăng xuất</span>
          </Button>
        </div>
      </Sheet>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b bg-card px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{workspaceContext}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search placeholder explicitly disabled until Sprint 2 Library search */}
            <div className="relative hidden lg:block">
              <Search
                className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                disabled
                aria-label="Tìm kiếm toàn cục (sắp ra mắt)"
                placeholder="Tìm kiếm (Sắp có)..."
                className="h-9 w-56 cursor-not-allowed rounded-md border bg-muted/50 pr-3 pl-8 text-xs text-muted-foreground"
              />
            </div>

            <ModeToggleSwitch initialMode={experienceMode} />
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
