'use client';

import { useRef, useState } from 'react';
import { Download, FileText, History, LoaderCircle, LockKeyhole } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ProjectDocument } from '@/modules/workspace/domain/workspace-model';
import type {
  DocumentType,
  SpecificationBlocker,
  SpecificationPayload,
  SpecificationSection,
  SpecificationSource,
} from '@/modules/workspace/domain/specification-contract';
import type {
  SpecificationCatalog,
  SpecificationPresentation,
} from '@/modules/workspace/domain/specification-presentation';
import { DocumentMarkdown, DocumentMetadata, DocumentSectionPreview } from './document-preview';
import { documentInput, DocumentSectionEditor } from './document-section-editor';
import { workspaceRequest, WorkspaceRequestError } from './project-client';

type Summary = { versionNumber: number; reviewStatus: string; createdAt: string };
type Version = Summary & {
  contentMd: string;
  payload: SpecificationPayload | null;
  parentVersionNumber: number | null;
};
type MutationResult =
  | { outcome: 'generated' | 'saved'; documentId: string; version: Version }
  | { outcome: 'blocked'; blockers: SpecificationBlocker[] }
  | { outcome: 'processing'; operationId: string };
type Request = {
  url: string;
  body: object;
  key: string;
  template?: SpecificationPresentation;
  locale: 'vi' | 'en';
  document: ProjectDocument | null;
};
type Draft = {
  documentId: string;
  parent: number;
  section: SpecificationSection;
  sources: SpecificationSource[];
  presentation: SpecificationPresentation;
  locale: 'vi' | 'en';
  roles: string[];
};

const reviewLabels: Record<string, string> = {
  draft: 'Bản nháp',
  reviewed: 'Đã rà soát',
  approved: 'Đã phê duyệt',
};
const blockerLabels: Record<SpecificationBlocker['reason'], string> = {
  missing_input: 'Thiếu dữ liệu',
  unresolved_decision: 'Cần quyết định',
  conflicting_sources: 'Nguồn mâu thuẫn',
};
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function ReviewBadge({ status }: { status: string }) {
  return (
    <Badge
      variant={
        status === 'approved' ? 'confirmed' : status === 'reviewed' ? 'secondary' : 'outline'
      }
    >
      {reviewLabels[status] ?? status}
    </Badge>
  );
}

function BlockerPanel({
  blockers,
  request,
  projectPath,
}: {
  blockers: SpecificationBlocker[];
  request: Request;
  projectPath: string;
}) {
  return (
    <section
      aria-label="Dữ liệu cần bổ sung"
      role="status"
      className="space-y-3 rounded-xl border border-status-assumed/40 bg-status-assumed/5 p-4"
    >
      <h3 className="font-semibold">Cần làm rõ trước khi sinh tài liệu</h3>
      <ul className="space-y-3">
        {blockers.map((blocker, index) => {
          const heading = request.template?.sections.find(({ key }) => key === blocker.sectionKey)
            ?.heading[request.locale];
          const sourceTypes = new Set(blocker.refs.map((ref) => ref.split(':')[0]));
          return (
            <li key={index} className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                {heading ?? blocker.sectionKey}
                <Badge variant="assumed">{blockerLabels[blocker.reason]}</Badge>
              </div>
              <p className="break-words">{blocker.question}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground [&_a]:underline [&_a]:underline-offset-2">
                {blocker.questionIds?.map((id, position) => (
                  <a
                    key={id}
                    href={projectPath + '/requirements#question-' + encodeURIComponent(id)}
                  >
                    Câu hỏi làm rõ {position + 1}
                  </a>
                ))}
                <a href={projectPath + '/requirements#requirements-panel'}>Yêu cầu</a>
                {(sourceTypes.has('decision') ||
                  blocker.reason === 'unresolved_decision' ||
                  blocker.reason === 'conflicting_sources') && (
                  <a href={projectPath + '/decisions'}>Quyết định</a>
                )}
                {!blocker.questionIds?.length && <a href={projectPath}>Brief dự án</a>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function downloadMarkdown(title: string, version: Version) {
  const blob = new Blob([version.contentMd], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = title.replace(/[\\/:*?"<>|]/g, '-') + '-v' + version.versionNumber + '.md';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DocumentsWorkspace({
  projectId,
  archived,
  initialDocuments,
  catalog,
}: {
  projectId: string;
  archived: boolean;
  initialDocuments: ProjectDocument[];
  catalog: SpecificationCatalog;
}) {
  const projectPath = '/projects/' + encodeURIComponent(projectId);
  const base = '/api' + projectPath;
  const [documents, setDocuments] = useState(initialDocuments);
  const [docType, setDocType] = useState<DocumentType | ''>('');
  const [locale, setLocale] = useState<'vi' | 'en'>('vi');
  const [selection, setSelection] = useState<string | null>(null);
  const [history, setHistory] = useState<Summary[]>([]);
  const [version, setVersion] = useState<Version | null>(null);
  const [comparison, setComparison] = useState<{ versionId: number; parent: Version } | null>(null);
  const [markdownMode, setMarkdownMode] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [blocked, setBlocked] = useState<{
    blockers: SpecificationBlocker[];
    request: Request;
  } | null>(null);
  const [retry, setRetry] = useState<Request | null>(null);

  const selected = documents.find(({ id }) => id === selection);
  const activeTemplate = catalog.active.find((template) => template.docType === selected?.docType);
  const payload = version?.payload;
  const presentation = catalog.available.find(
    (item) => item.configDigest === payload?.configDigest,
  );
  const current = Boolean(version && version.versionNumber === history[0]?.versionNumber);
  const latestApproved = history.find(({ reviewStatus }) => reviewStatus === 'approved');
  const canWrite = !archived && current && Boolean(version && payload && presentation);
  const canRegenerateAll =
    !archived && Boolean(selected && activeTemplate && (current || !history.length));
  const stale = Boolean(selected?.contextStale && current);
  const draftMatches = Boolean(
    draft && current && selection === draft.documentId && version?.versionNumber === draft.parent,
  );
  const parent = comparison?.versionId === version?.versionNumber ? comparison?.parent : undefined;

  async function perform(operation: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setAnnouncement('');
    try {
      await operation();
    } catch (cause) {
      const message =
        cause instanceof WorkspaceRequestError ? cause.message : 'Không thể kết nối với Workspace.';
      const fields =
        cause instanceof WorkspaceRequestError
          ? cause.details
              ?.filter(({ issue }) => issue === 'context_changed')
              .map(
                ({ field }) =>
                  presentation?.sections.find(({ key }) => key === field)?.heading[
                    payload?.locale ?? locale
                  ] ?? field,
              )
          : undefined;
      setError(fields?.length ? message + ' ' + fields.join(', ') : message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function loadVersion(documentId: string, number: number) {
    const data = await workspaceRequest<{ version: Version }>(
      base + '/documents/' + documentId + '/versions/' + number,
      'GET',
    );
    return data.version;
  }

  async function loadDocument(documentId: string) {
    const data = await workspaceRequest<{ versions: Summary[] }>(
      base + '/documents/' + documentId + '/versions?summary=1',
      'GET',
    );
    const latest = data.versions[0];
    const chosen = latest ? await loadVersion(documentId, latest.versionNumber) : null;
    setSelection(documentId);
    setHistory(data.versions);
    setVersion(chosen);
    setComparison(null);
  }

  async function submit(request: Request) {
    setBlocked(null);
    setRetry(null);
    let result: MutationResult;
    try {
      result = await workspaceRequest<MutationResult>(request.url, 'POST', request.body, {
        'Idempotency-Key': request.key,
      });
    } catch (cause) {
      if (!(cause instanceof WorkspaceRequestError) || cause.status >= 500) setRetry(request);
      throw cause;
    }
    if (result.outcome === 'processing') {
      setAnnouncement('Yêu cầu đang xử lý. Bạn có thể kiểm tra lại kết quả.');
      setRetry(request);
      return;
    }
    if (result.outcome === 'blocked') {
      setBlocked({ blockers: result.blockers, request });
      return;
    }
    const { documentId, version: saved } = result;
    const existing = request.document;
    const savedHeader: ProjectDocument = {
      id: documentId,
      title: existing?.title ?? request.template?.title[request.locale] ?? 'Tài liệu',
      docType: existing?.docType ?? saved.payload?.docType ?? '',
      latestVersionNumber: saved.versionNumber,
      contextStale: false,
      latestVersion: {
        contentMd: saved.contentMd,
        reviewStatus: saved.reviewStatus,
        createdAt: saved.createdAt,
      },
    };
    setDocuments((previous) => [savedHeader, ...previous.filter(({ id }) => id !== documentId)]);
    setSelection(documentId);
    setVersion(saved);
    const { versionNumber, reviewStatus, createdAt } = saved;
    setHistory((previous) => [
      { versionNumber, reviewStatus, createdAt },
      ...(existing?.id === selection
        ? previous.filter((item) => item.versionNumber < versionNumber)
        : []),
    ]);
    setDraft(null);
    setMarkdownMode(false);
    setAnnouncement(
      (reviewLabels[saved.reviewStatus] ?? saved.reviewStatus) + ' · v' + saved.versionNumber,
    );
    await loadDocument(documentId);
  }

  function mutate(
    url: string,
    body: object,
    template?: SpecificationPresentation,
    document: ProjectDocument | null = null,
    language = locale,
  ) {
    return perform(() =>
      submit({ url, body, key: crypto.randomUUID(), template, document, locale: language }),
    );
  }

  function generate(existing?: ProjectDocument) {
    const template = catalog.active.find((item) => item.docType === (existing?.docType ?? docType));
    if (!template) return;
    const language = existing ? (payload?.locale ?? locale) : locale;
    void mutate(
      base + '/specs/generate',
      {
        docType: template.docType,
        locale: language,
        ...(existing
          ? { documentId: existing.id, expectedVersionNumber: history[0]?.versionNumber ?? 0 }
          : {}),
      },
      template,
      existing ?? null,
      language,
    );
  }

  function changeVersion(
    action: 'review' | 'approve' | 'edit' | 'regenerate',
    section?: SpecificationSection,
  ) {
    if (!selected || !version || !payload || !canWrite) return;
    const path = section
      ? '/sections/' + encodeURIComponent(section.key) + '/' + action
      : '/' + action;
    void mutate(
      base + '/documents/' + selected.id + path,
      {
        expectedVersionNumber: version.versionNumber,
        ...(action === 'edit' ? { blocks: section?.blocks } : {}),
      },
      presentation,
      selected,
      payload.locale,
    );
  }

  function beginEdit(section: SpecificationSection) {
    const config = presentation?.sections.find(({ key }) => key === section.key);
    if (!selected || !version || !canWrite || !config || !presentation || !payload) return;
    void perform(async () => {
      const data = await workspaceRequest<{ sources: SpecificationSource[] }>(
        base +
          '/documents/' +
          selected.id +
          '/sections/' +
          encodeURIComponent(section.key) +
          '/sources?version=' +
          version.versionNumber,
        'GET',
      );
      setBlocked(null);
      setDraft({
        documentId: selected.id,
        parent: version.versionNumber,
        section,
        sources: data.sources,
        presentation,
        locale: payload.locale,
        roles: config.roles,
      });
    });
  }

  function refresh() {
    if (!selected) return;
    void perform(async () => {
      const listing = await workspaceRequest<{ documents: ProjectDocument[] }>(
        base + '/documents',
        'GET',
      );
      await loadDocument(selected.id);
      setDocuments(listing.documents);
    });
  }

  return (
    <section aria-labelledby="documents-title" className="space-y-4">
      <h2 id="documents-title" className="text-lg font-semibold">
        Tài liệu dự án
      </h2>
      {!archived && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            generate();
          }}
        >
          <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">
            <span>Loại tài liệu</span>
            <select
              className={documentInput}
              value={docType}
              required
              disabled={busy || Boolean(draft)}
              onChange={(event) => setDocType(event.target.value as DocumentType | '')}
            >
              <option value="">Chọn loại tài liệu</option>
              {catalog.active.map((template) => (
                <option key={template.docType} value={template.docType}>
                  {template.title[locale]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Ngôn ngữ</span>
            <select
              className={documentInput}
              value={locale}
              disabled={busy || Boolean(draft)}
              onChange={(event) => setLocale(event.target.value === 'en' ? 'en' : 'vi')}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </label>
          <Button type="submit" disabled={!docType || busy || Boolean(draft)}>
            Sinh tài liệu
          </Button>
        </form>
      )}

      {busy && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Đang xử lý…
        </p>
      )}
      {announcement && (
        <p role="status" className="text-sm text-muted-foreground">
          {announcement}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-error/40 p-3 text-sm text-status-error"
        >
          {error}
        </div>
      )}
      {retry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void perform(() => submit(retry))}
        >
          Kiểm tra hoặc thử lại yêu cầu
        </Button>
      )}
      {blocked && <BlockerPanel projectPath={projectPath} {...blocked} />}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)]">
        <nav aria-label="Danh sách tài liệu" className="min-w-0 rounded-xl border bg-card p-2">
          {!documents.length ? (
            <p className="p-2 text-sm text-muted-foreground">Dự án chưa có tài liệu đã lưu.</p>
          ) : (
            <ul className="space-y-1">
              {documents.map((document) => (
                <li key={document.id}>
                  <button
                    type="button"
                    aria-current={selection === document.id ? 'true' : undefined}
                    disabled={busy || Boolean(draft)}
                    onClick={() =>
                      void perform(async () => {
                        await loadDocument(document.id);
                        setBlocked(null);
                        setRetry(null);
                        setMarkdownMode(false);
                      })
                    }
                    className="w-full space-y-2 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-current:bg-muted disabled:opacity-60"
                  >
                    <span className="block break-words text-sm font-medium">{document.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {document.latestVersion && (
                        <>
                          <span className="text-xs text-muted-foreground">
                            v{document.latestVersionNumber}
                          </span>
                          <ReviewBadge status={document.latestVersion.reviewStatus} />
                        </>
                      )}
                      {document.contextStale && (
                        <Badge variant="assumed">Ngữ cảnh đã thay đổi</Badge>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>

        {selected && (
          <article className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <header className="space-y-3 border-b pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-words text-lg font-semibold">{selected.title}</h3>
                {version && <ReviewBadge status={version.reviewStatus} />}
                {version?.reviewStatus === 'approved' && (
                  <LockKeyhole
                    aria-label="Phiên bản đã khóa"
                    className="size-4 text-status-confirmed"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                {history.length > 0 && (
                  <label className="min-w-0 space-y-1 text-sm">
                    <span className="flex items-center gap-1">
                      <History aria-hidden className="size-4" />
                      Lịch sử phiên bản
                    </span>
                    <select
                      className={documentInput}
                      value={version?.versionNumber ?? ''}
                      disabled={busy || Boolean(draft)}
                      onChange={(event) => {
                        const number = Number(event.target.value);
                        void perform(async () => {
                          setVersion(await loadVersion(selected.id, number));
                          setComparison(null);
                          setBlocked(null);
                          setRetry(null);
                        });
                      }}
                    >
                      {history.map((item) => (
                        <option key={item.versionNumber} value={item.versionNumber}>
                          v{item.versionNumber} ·{' '}
                          {history[0]?.versionNumber === item.versionNumber ? 'Hiện tại · ' : ''}
                          {reviewLabels[item.reviewStatus] ?? item.reviewStatus}
                          {' · '}
                          {dateFormat.format(new Date(item.createdAt))}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {latestApproved && version?.versionNumber !== latestApproved.versionNumber && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || Boolean(draft)}
                    onClick={() =>
                      void perform(async () => {
                        setVersion(await loadVersion(selected.id, latestApproved.versionNumber));
                        setComparison(null);
                        setBlocked(null);
                        setRetry(null);
                      })
                    }
                  >
                    Mở bản đã phê duyệt v{latestApproved.versionNumber}
                  </Button>
                )}
                <Button size="sm" variant="outline" disabled={busy} onClick={refresh}>
                  Tải lại
                </Button>
              </div>
              {stale && (
                <p role="status" className="text-sm text-status-assumed">
                  Ngữ cảnh dự án đã đổi. Hãy sinh lại nội dung trước khi rà soát.
                </p>
              )}
              {version?.reviewStatus === 'approved' && (
                <p className="text-sm text-muted-foreground">
                  Bản v{version.versionNumber} đã khóa. Sinh lại hoặc chỉnh sửa sẽ tạo một bản nháp
                  mới.
                </p>
              )}
              {draft && !draftMatches && (
                <div role="alert" className="space-y-2 text-sm">
                  <p>
                    Phiên bản hiện hành đã đổi. Bản chỉnh sửa từ v{draft.parent} vẫn ở bên dưới để
                    bạn đối chiếu.
                  </p>
                  <DocumentSectionEditor
                    sectionKey={draft.section.key}
                    blocks={draft.section.blocks}
                    sources={draft.sources}
                    presentation={draft.presentation}
                    locale={draft.locale}
                    roles={draft.roles}
                    projectId={projectId}
                    disabled
                    onChange={() => {}}
                    onSave={() => {}}
                    onCancel={() => {}}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setDraft(null)}
                  >
                    Đóng chỉnh sửa cũ
                  </Button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {version && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => downloadMarkdown(selected.title, version)}
                  >
                    <Download aria-hidden className="size-4" />
                    Tải Markdown
                  </Button>
                )}
                {version && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-pressed={markdownMode}
                    disabled={busy || Boolean(draft)}
                    onClick={() => setMarkdownMode(!markdownMode)}
                  >
                    {markdownMode ? 'Xem trước' : 'Xem mã Markdown'}
                  </Button>
                )}
                {version?.parentVersionNumber && !markdownMode && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-pressed={Boolean(parent)}
                    disabled={busy || Boolean(draft)}
                    onClick={() => {
                      if (parent) setComparison(null);
                      else
                        void perform(async () =>
                          setComparison({
                            versionId: version.versionNumber,
                            parent: await loadVersion(selected.id, version.parentVersionNumber!),
                          }),
                        );
                    }}
                  >
                    {parent ? 'Đóng so sánh' : 'So sánh với v' + version.parentVersionNumber}
                  </Button>
                )}
                {canRegenerateAll && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || Boolean(draft)}
                    onClick={() => generate(selected)}
                  >
                    Sinh lại toàn bộ
                  </Button>
                )}
                {canWrite && version?.reviewStatus === 'draft' && (
                  <Button
                    size="sm"
                    disabled={busy || stale || Boolean(draft)}
                    onClick={() => changeVersion('review')}
                  >
                    Đánh dấu đã rà soát
                  </Button>
                )}
                {canWrite && version?.reviewStatus === 'reviewed' && (
                  <Button
                    size="sm"
                    disabled={busy || stale || Boolean(draft)}
                    onClick={() => changeVersion('approve')}
                  >
                    Phê duyệt phiên bản
                  </Button>
                )}
              </div>
            </header>

            {!version ? (
              <p className="text-sm text-muted-foreground">Chưa có nội dung phiên bản.</p>
            ) : (
              <>
                {payload ? (
                  <DocumentMetadata projectId={projectId} payload={payload} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Phiên bản này chưa có metadata nguồn.
                  </p>
                )}
                {parent && (!parent.payload || !payload || !presentation) && (
                  <section className="space-y-2 rounded-lg border bg-muted/20 p-3">
                    <h4 className="text-sm font-medium">Nội dung v{parent.versionNumber}</h4>
                    <DocumentMarkdown>{parent.contentMd}</DocumentMarkdown>
                  </section>
                )}
                {parent?.payload &&
                  payload &&
                  presentation &&
                  parent.contentMd === version.contentMd && (
                    <p className="text-sm text-muted-foreground">
                      Nội dung giống v{parent.versionNumber}.
                    </p>
                  )}
                {markdownMode ? (
                  <pre className="max-h-[36rem] overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm">
                    {version.contentMd}
                  </pre>
                ) : payload && presentation ? (
                  <div className="space-y-5">
                    {payload.sections.map((section) => {
                      const config = presentation.sections.find(({ key }) => key === section.key);
                      const editing = draftMatches && draft?.section.key === section.key;
                      const previous = parent?.payload?.sections.find(
                        ({ key }) => key === section.key,
                      );
                      const previousPresentation = catalog.available.find(
                        ({ configDigest }) => configDigest === parent?.payload?.configDigest,
                      );
                      return (
                        <section key={section.key} className="space-y-3 rounded-lg border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="break-words font-semibold">
                              {config?.heading[payload.locale] ?? section.key}
                            </h4>
                            {canWrite && config && !editing && (
                              <div className="flex flex-wrap gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy || stale || Boolean(draft)}
                                  onClick={() => beginEdit(section)}
                                >
                                  {version.reviewStatus === 'approved'
                                    ? 'Sửa thành bản nháp'
                                    : 'Chỉnh sửa'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={busy || Boolean(draft)}
                                  onClick={() => changeVersion('regenerate', section)}
                                >
                                  Sinh lại mục
                                </Button>
                              </div>
                            )}
                          </div>
                          {editing && draft && config ? (
                            <DocumentSectionEditor
                              sectionKey={section.key}
                              blocks={draft.section.blocks}
                              sources={draft.sources}
                              presentation={presentation}
                              locale={payload.locale}
                              roles={config.roles}
                              projectId={projectId}
                              disabled={busy}
                              onChange={(blocks) =>
                                setDraft({ ...draft, section: { key: section.key, blocks } })
                              }
                              onSave={() => changeVersion('edit', draft.section)}
                              onCancel={() => setDraft(null)}
                            />
                          ) : (
                            <DocumentSectionPreview
                              section={section}
                              locale={payload.locale}
                              labels={presentation.labels}
                              sources={payload.sources}
                              projectId={projectId}
                            />
                          )}
                          {previous &&
                            parent?.payload &&
                            previousPresentation &&
                            JSON.stringify(previous) !== JSON.stringify(section) && (
                              <aside className="space-y-2 rounded-md bg-muted/40 p-3">
                                <h5 className="text-sm font-medium">
                                  Trước đó · v{parent.versionNumber}
                                </h5>
                                <DocumentSectionPreview
                                  section={previous}
                                  locale={parent.payload.locale}
                                  labels={previousPresentation.labels}
                                  sources={parent.payload.sources}
                                  projectId={projectId}
                                />
                              </aside>
                            )}
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <DocumentMarkdown>{version.contentMd}</DocumentMarkdown>
                )}
              </>
            )}
          </article>
        )}
        {!selected && documents.length > 0 && (
          <p className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
            <FileText aria-hidden className="size-4" />
            Chọn tài liệu để xem nội dung và lịch sử phiên bản.
          </p>
        )}
      </div>
    </section>
  );
}
