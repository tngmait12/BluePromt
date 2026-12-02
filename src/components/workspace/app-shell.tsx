'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  FolderKanban,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/utils/cn';
import { ModeToggleSwitch, type ExperienceMode } from './mode-toggle';
import { PRIMARY_NAV_ITEMS, type NavItem } from './navigation-config';

export interface AppShellProps {
  userEmail: string;
  userDisplayName: string | null;
  experienceMode: ExperienceMode;
  workspaceContext?: string;
  children: React.ReactNode;
}

function getNavIcon(id: string) {
  switch (id) {
    case 'dashboard':
      return <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'studio':
      return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'library':
      return <Library className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'executions':
      return <History className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'projects':
      return <FolderKanban className="h-4 w-4 shrink-0" aria-hidden="true" />;
    default:
      return <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

function NavList({
  items,
  pathname,
  collapsed,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);

        if (!item.enabled) {
          return (
            <li key={item.id}>
              <span
                aria-disabled="true"
                title={collapsed ? `${item.label} (${item.statusLabel ?? 'Sắp có'})` : undefined}
                className="flex cursor-not-allowed items-center justify-between rounded-md px-3 py-2 text-sm text-muted-foreground/60"
              >
                <span className="flex items-center gap-2.5">
                  {getNavIcon(item.id)}
                  {!collapsed && <span>{item.label}</span>}
                </span>
                {!collapsed && item.statusLabel && (
                  <Badge variant="outline" className="text-[10px]">
                    {item.statusLabel}
                  </Badge>
                )}
              </span>
            </li>
          );
        }

        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              {getNavIcon(item.id)}
              {!collapsed && <span>{item.label}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({
  userEmail,
  userDisplayName,
  experienceMode,
  workspaceContext = 'Personal Workspace',
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentMode, setCurrentMode] = useState<ExperienceMode>(experienceMode);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          mobileMenuTriggerRef.current?.focus();
        }
        if (userMenuOpen) {
          setUserMenuOpen(false);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, userMenuOpen]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      toast.success('Đã đăng xuất.');
      router.push('/auth');
      router.refresh();
    } catch {
      toast.error('Không thể đăng xuất. Vui lòng thử lại.');
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Điều hướng chính"
        className={cn(
          'hidden border-r bg-card transition-[width] duration-150 md:flex md:flex-col',
          sidebarCollapsed ? 'w-16' : 'w-64',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-3">
          {!sidebarCollapsed && (
            <Link href="/dashboard" className="text-base font-semibold tracking-tight">
              PromptForge
            </Link>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        <nav className="flex-1 p-2">
          <NavList items={PRIMARY_NAV_ITEMS} pathname={pathname} collapsed={sidebarCollapsed} />
        </nav>

        {!sidebarCollapsed && (
          <div className="border-t p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              {currentMode === 'general' ? 'Guided Mode' : 'Advanced Mode'}
            </p>
            <p className="mt-0.5">
              {currentMode === 'general'
                ? 'Hiển thị đơn giản, hướng dẫn từng bước.'
                : 'Hiển thị đầy đủ tham số & system context.'}
            </p>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu điều hướng">
          <div
            className="fixed inset-0 bg-foreground/20 backdrop-blur-xs"
            onClick={() => {
              setMobileMenuOpen(false);
              mobileMenuTriggerRef.current?.focus();
            }}
          />
          <aside className="relative z-10 flex h-full w-72 flex-col border-r bg-card p-3 shadow-lg">
            <div className="flex h-12 items-center justify-between border-b pb-2">
              <span className="text-base font-semibold tracking-tight">PromptForge</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Đóng menu"
                onClick={() => {
                  setMobileMenuOpen(false);
                  mobileMenuTriggerRef.current?.focus();
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <nav className="mt-3 flex-1">
              <NavList
                items={PRIMARY_NAV_ITEMS}
                pathname={pathname}
                collapsed={false}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur-xs">
          <div className="flex items-center gap-2.5">
            <Button
              ref={mobileMenuTriggerRef}
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>

            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">{workspaceContext}</span>
              <Badge variant="outline" className="hidden sm:inline-flex">
                Multi-provider (Server)
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search placeholder explicitly disabled until Sprint 2 Library search */}
            <div className="relative hidden lg:block">
              <Search
                className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                disabled
                aria-label="Tìm kiếm (sắp có ở Sprint 2)"
                placeholder="Tìm kiếm (Sprint 2)..."
                className="h-8 w-56 cursor-not-allowed rounded-md border bg-muted/60 pr-3 pl-8 text-xs text-muted-foreground"
              />
            </div>

            <ModeToggleSwitch value={currentMode} onChange={setCurrentMode} />

            {/* User Menu */}
            <div className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="gap-1.5"
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden max-w-36 truncate sm:inline">
                  {userDisplayName || userEmail}
                </span>
              </Button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-md border bg-card p-2 shadow-md"
                >
                  <div className="border-b px-2 py-1.5 text-xs">
                    <p className="truncate font-medium">{userDisplayName || 'Người dùng'}</p>
                    <p className="truncate text-muted-foreground">{userEmail}</p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isLoggingOut}
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-destructive hover:bg-accent"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
