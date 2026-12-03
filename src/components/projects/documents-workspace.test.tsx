// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  SpecificationPayload,
  SpecificationSource,
} from '@/modules/workspace/domain/specification-contract';
import { specificationCatalog } from '@/modules/workspace/domain/specification-presentation';
import { DocumentMarkdown } from './document-preview';
import { DocumentsWorkspace } from './documents-workspace';

vi.mock('server-only', () => ({}));

const catalog = specificationCatalog();
const template = catalog.active[0]!;
const scope = template.sections[0]!;
const source: SpecificationSource = {
  ref: 'requirement:123:description',
  sourceType: 'requirement',
  sourceId: '28feea88-1fcc-4dcd-b453-e8f891d8860b',
  field: 'description',
  code: 'REQ-1',
  sourceStatus: 'confirmed',
  category: 'goal',
  value: 'Sắp xếp danh sách đọc.',
  valueDigest: '0'.repeat(64),
};
const payload: SpecificationPayload = {
  schemaVersion: 1,
  docType: template.docType,
  locale: 'vi',
  templateVersion: template.templateVersion,
  sharedVersion: '1.0.0',
  configDigest: template.configDigest,
  briefRevision: 1,
  contextDigest: '0'.repeat(64),
  sources: [source],
  requirementIds: [source.sourceId],
  decisionIds: [],
  sections: template.sections.map(({ key }) => ({
    key,
    blocks:
      key === scope.key
        ? [
            { role: 'item', groupKey: key, content: { kind: 'confirmed_fact', ref: source.ref } },
            {
              role: 'item',
              groupKey: key,
              content: {
                kind: 'recommendation',
                proposalMd: '**Nhóm** theo chủ đề.',
                refs: [source.ref],
              },
            },
          ]
        : [],
  })),
};
const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
const createdAt = '2026-12-03T02:00:00.000Z';
type Version = {
  versionNumber: number;
  reviewStatus: string;
  createdAt: string;
  parentVersionNumber: number | null;
  contentMd: string;
  payload: SpecificationPayload;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Documents Workspace', () => {
  it('shows configured blockers, edits and regenerates one section, then reviews and opens approved history', async () => {
    const versions: Version[] = [];
    let blocked = true;
    function append(reviewStatus: string, versionPayload = versions[0]?.payload ?? payload) {
      const parentVersionNumber = versions[0]?.versionNumber ?? null;
      const version = {
        versionNumber: (parentVersionNumber ?? 0) + 1,
        parentVersionNumber,
        reviewStatus,
        createdAt,
        contentMd:
          '# ' +
          template.title.vi +
          '\n\n' +
          versionPayload.sections
            .flatMap(({ blocks }) =>
              blocks.map(({ content }) =>
                content.kind === 'recommendation' ? content.proposalMd : source.value,
              ),
            )
            .join('\n'),
        payload: versionPayload,
      };
      versions.unshift(version);
      return version;
    }
    const requests = vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input, 'http://localhost');
      if (init.method === 'GET') {
        if (url.pathname.endsWith('/sources')) return ok({ sources: [source] });
        if (url.pathname.endsWith('/versions')) return ok({ versions });
        return ok({
          version: versions.find(
            ({ versionNumber }) => versionNumber === Number(url.pathname.split('/').at(-1)),
          ),
        });
      }
      expect(new Headers(init.headers).get('Idempotency-Key')).toBeTruthy();
      const body = JSON.parse(String(init.body));
      if (url.pathname.endsWith('/specs/generate')) {
        if (blocked) {
          blocked = false;
          return ok({
            outcome: 'blocked',
            blockers: [
              {
                sectionKey: scope.key,
                reason: 'missing_input',
                inputKey: 'goal',
                question: 'Mục tiêu của dự án là gì?',
                refs: [],
                questionIds: ['question-id'],
              },
            ],
          });
        }
        return ok({ outcome: 'generated', documentId: 'doc-1', version: append('draft', payload) });
      }
      expect(body.expectedVersionNumber).toBe(versions[0]?.versionNumber);
      if (url.pathname.endsWith('/edit')) {
        expect(url.pathname).toContain('/sections/' + scope.key + '/');
        expect(body.blocks[1].content.proposalMd).toBe('**Đề xuất đã sửa**');
        return ok({
          outcome: 'saved',
          documentId: 'doc-1',
          version: append('draft', {
            ...payload,
            sections: payload.sections.map((section) =>
              section.key === scope.key ? { ...section, blocks: body.blocks } : section,
            ),
          }),
        });
      }
      if (url.pathname.endsWith('/regenerate')) {
        expect(url.pathname).toContain('/sections/' + scope.key + '/');
        expect(body).toEqual({ expectedVersionNumber: 2 });
        return ok({ outcome: 'generated', documentId: 'doc-1', version: append('draft', payload) });
      }
      return ok({
        outcome: 'saved',
        documentId: 'doc-1',
        version: append(url.pathname.endsWith('/approve') ? 'approved' : 'reviewed'),
      });
    });
    vi.stubGlobal('fetch', requests);
    render(
      <DocumentsWorkspace
        projectId="project-1"
        archived={false}
        initialDocuments={[]}
        catalog={catalog}
      />,
    );
    expect(within(screen.getByLabelText('Loại tài liệu')).getAllByRole('option')).toHaveLength(9);
    fireEvent.change(screen.getByLabelText('Loại tài liệu'), {
      target: { value: template.docType },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sinh tài liệu' }));
    expect(await screen.findByText('Mục tiêu của dự án là gì?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Câu hỏi làm rõ 1' })).toHaveAttribute(
      'href',
      '/projects/project-1/requirements#question-question-id',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sinh tài liệu' }));
    expect(await screen.findByText(source.sourceId, { exact: true })).toBeInTheDocument();
    const section = () =>
      within(screen.getByRole('heading', { name: scope.heading.vi }).closest('section')!);
    expect(section().getByText('Nhóm').tagName).toBe('STRONG');
    const generateCalls = requests.mock.calls.filter(([url]) => url.endsWith('/specs/generate'));
    expect(generateCalls[0]![1].headers).not.toEqual(generateCalls[1]![1].headers);
    await waitFor(() => expect(section().getByRole('button', { name: 'Chỉnh sửa' })).toBeEnabled());
    fireEvent.click(section().getByRole('button', { name: 'Chỉnh sửa' }));
    fireEvent.change(await screen.findByLabelText('Đề xuất Markdown'), {
      target: { value: '**Đề xuất đã sửa**' },
    });
    fireEvent.click(section().getByRole('button', { name: 'Xem trước chỉnh sửa' }));
    expect(section().getByText('Đề xuất đã sửa').tagName).toBe('STRONG');
    fireEvent.click(section().getByRole('button', { name: 'Lưu thành phiên bản mới' }));
    await waitFor(() => expect(screen.getByLabelText('Lịch sử phiên bản')).toHaveValue('2'));
    await waitFor(() =>
      expect(section().getByRole('button', { name: 'Sinh lại mục' })).toBeEnabled(),
    );
    fireEvent.click(section().getByRole('button', { name: 'Sinh lại mục' }));
    await waitFor(() => expect(screen.getByLabelText('Lịch sử phiên bản')).toHaveValue('3'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'So sánh với v2' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'So sánh với v2' }));
    expect(await screen.findByText('Trước đó · v2')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Đánh dấu đã rà soát' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã rà soát' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Phê duyệt phiên bản' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt phiên bản' }));
    expect(await screen.findByText(/Bản v5 đã khóa/)).toBeInTheDocument();
    expect(section().getByRole('button', { name: 'Sửa thành bản nháp' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Lịch sử phiên bản')).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Lịch sử phiên bản'), { target: { value: '2' } });
    await waitFor(() => expect(section().getByText('Đề xuất đã sửa')).toBeInTheDocument());
    expect(section().queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mở bản đã phê duyệt v5' })).toBeInTheDocument();
  });

  it('renders Markdown formatting with inert HTML, links and images', () => {
    const { container } = render(
      <DocumentMarkdown>
        {
          '**Đề xuất**\n\n<span>HTML</span>\n\n[Liên kết](https://example.invalid) ![Ảnh](https://example.invalid/image)'
        }
      </DocumentMarkdown>,
    );
    expect(container.querySelector('strong')).toHaveTextContent('Đề xuất');
    expect(container.querySelector('span, a, img')).toBeNull();
  });
});
