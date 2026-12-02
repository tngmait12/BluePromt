'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Archive, ArchiveRestore, Download, Search, Star, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { LibraryPromptItem } from '@/modules/prompt-studio/infrastructure/drizzle-library-repository';

export function PromptLibraryView() {
  const [items, setItems] = useState<LibraryPromptItem[]>([]);
  const [search, setSearch] = useState('');
  const [taskType, setTaskType] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [archived, setArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'title'>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const limit = 10;

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
      sortBy,
      sortOrder,
      favoriteOnly: String(favoriteOnly),
      archived: String(archived),
    });
    if (search.trim()) params.set('search', search.trim());
    if (taskType) params.set('taskType', taskType);
    if (tagFilter.trim()) params.set('tag', tagFilter.trim());
    return params.toString();
  }, [archived, favoriteOnly, offset, search, sortBy, sortOrder, tagFilter, taskType]);

  const loadLibrary = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/prompts?${buildQueryString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json?.error?.message ?? 'Không thể tải Prompt Library.');
        return;
      }

      setItems(json.data.items);
      setHasMore(json.data.hasMore);
    } catch {
      setError('Lỗi kết nối khi tải danh sách prompt.');
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    let active = true;
    fetch(`/api/prompts?${buildQueryString()}`)
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.ok) {
          setError(json?.error?.message ?? 'Không thể tải Prompt Library.');
          return;
        }
        setError(null);
        setItems(json.data.items);
        setHasMore(json.data.hasMore);
      })
      .catch(() => {
        if (active) setError('Lỗi kết nối khi tải danh sách prompt.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildQueryString]);

  async function toggleFavorite(item: LibraryPromptItem) {
    const res = await fetch(`/api/prompts/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isFavorite: !item.isFavorite }),
    });
    if (res.ok) {
      toast.success(!item.isFavorite ? 'Đã đánh dấu yêu thích.' : 'Đã bỏ yêu thích.');
      void loadLibrary();
    }
  }

  async function toggleArchive(item: LibraryPromptItem) {
    const nextArchived = item.archivedAt === null;
    const res = await fetch(`/api/prompts/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: nextArchived }),
    });
    if (res.ok) {
      toast.success(nextArchived ? 'Đã lưu trữ prompt.' : 'Đã khôi phục prompt.');
      void loadLibrary();
    }
  }

  async function handleAddTag(item: LibraryPromptItem) {
    const tagInput = window.prompt('Nhập tag mới (hoặc nhiều tag cách nhau bởi dấu phẩy):');
    if (tagInput === null) return;
    const nextTags = tagInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const merged = Array.from(new Set([...item.tags, ...nextTags]));

    const res = await fetch(`/api/prompts/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: merged }),
    });
    if (res.ok) {
      toast.success('Đã cập nhật tags.');
      void loadLibrary();
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Prompt Library</h1>
          <p className="text-sm text-muted-foreground">
            Tìm kiếm, gắn tag, quản lý phiên bản bất biến và export prompt của bạn.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/studio">Tạo prompt mới</Link>
        </Button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Tìm kiếm prompt"
            value={search}
            onChange={(e) => {
              setOffset(0);
              setSearch(e.target.value);
            }}
            placeholder="Tìm theo tiêu đề hoặc mô tả..."
            className="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm"
          />
        </div>

        <select
          aria-label="Lọc theo task type"
          value={taskType}
          onChange={(e) => {
            setOffset(0);
            setTaskType(e.target.value);
          }}
          className="h-9 rounded-md border bg-background px-2.5 text-sm"
        >
          <option value="">Tất cả tác vụ</option>
          <option value="general">General</option>
          <option value="writing">Writing</option>
          <option value="coding">Coding</option>
          <option value="analysis">Analysis</option>
          <option value="extraction">Extraction</option>
          <option value="planning">Planning</option>
        </select>

        <input
          type="text"
          aria-label="Lọc theo tag"
          value={tagFilter}
          onChange={(e) => {
            setOffset(0);
            setTagFilter(e.target.value);
          }}
          placeholder="Lọc theo tag..."
          className="h-9 rounded-md border bg-background px-2.5 text-sm"
        />

        <select
          aria-label="Sắp xếp"
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [by, order] = e.target.value.split(':') as ['updatedAt' | 'title', 'asc' | 'desc'];
            setSortBy(by);
            setSortOrder(order);
          }}
          className="h-9 rounded-md border bg-background px-2.5 text-sm"
        >
          <option value="updatedAt:desc">Mới cập nhật</option>
          <option value="updatedAt:asc">Cũ nhất</option>
          <option value="title:asc">Tên A-Z</option>
          <option value="title:desc">Tên Z-A</option>
        </select>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={favoriteOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setOffset(0);
              setFavoriteOnly((p) => !p);
            }}
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
            Yêu thích
          </Button>
          <Button
            type="button"
            variant={archived ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setOffset(0);
              setArchived((p) => !p);
            }}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            Lưu trữ
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-status-error/30 bg-status-error/5 p-4 text-sm">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border bg-card p-10 text-center">
          <p className="text-sm font-medium">Không tìm thấy prompt nào</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Hãy tạo prompt mới trong Prompt Studio hoặc thay đổi bộ lọc hiện tại.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/prompts/${item.id}/versions`}
                    className="truncate text-base font-semibold hover:underline"
                  >
                    {item.title}
                  </Link>
                  <Badge variant="outline">v{item.latestVersionNumber}</Badge>
                  <Badge variant="secondary">{item.taskType}</Badge>
                  {item.tags.map((t) => (
                    <Badge key={t} variant="outline" className="text-[11px]">
                      #{t}
                    </Badge>
                  ))}
                </div>
                {item.description && (
                  <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Đánh dấu yêu thích ${item.title}`}
                  onClick={() => toggleFavorite(item)}
                >
                  <Star
                    className={`h-4 w-4 ${item.isFavorite ? 'fill-current text-status-assumed' : ''}`}
                    aria-hidden="true"
                  />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Quản lý tag cho ${item.title}`}
                  onClick={() => handleAddTag(item)}
                >
                  <Tag className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={item.archivedAt ? `Khôi phục ${item.title}` : `Lưu trữ ${item.title}`}
                  onClick={() => toggleArchive(item)}
                >
                  {item.archivedAt ? (
                    <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Archive className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/prompts/${item.id}/export?format=markdown`}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    .md
                  </a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/prompts/${item.id}/versions`}>Versions &amp; Đánh giá</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={offset === 0}
          onClick={() => setOffset((p) => Math.max(0, p - limit))}
        >
          Trang trước
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasMore}
          onClick={() => setOffset((p) => p + limit)}
        >
          Trang sau
        </Button>
      </div>
    </div>
  );
}
