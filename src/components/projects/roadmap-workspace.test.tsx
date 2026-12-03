// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  testProject,
  testRoadmap,
  testSources,
  testTemplate,
} from '@/modules/context-workflow/testing/workflow-fixtures';
import type { WorkflowView } from '@/modules/context-workflow/application/workflow-service';
import { roadmapPresentation } from '@/modules/context-workflow/domain/workflow-rules';
import { RoadmapWorkspace } from './roadmap-workspace';

function fixture(withRoadmap = true): WorkflowView {
  const roadmap = testRoadmap();
  return {
    project: structuredClone(testProject),
    roadmap: withRoadmap ? roadmap : null,
    templates: [{ id: roadmap.templateId, definition: structuredClone(testTemplate) }],
    events: [],
    presentation: withRoadmap ? roadmapPresentation(roadmap, testSources()) : null,
  };
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('requires an applicable project type before creating a roadmap and uses the chosen template', async () => {
  const view = fixture(false);
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response(JSON.stringify({ ok: true, data: fixture() })),
  );
  vi.stubGlobal('fetch', fetch);
  render(<RoadmapWorkspace initial={view} />);
  expect(screen.getByRole('button', { name: 'Tạo roadmap' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Loại project'), { target: { value: 'research' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tạo roadmap' }));
  await screen.findByRole('article', { name: 'discovery' });
  expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toEqual({
    projectType: 'research',
    templateId: testRoadmap().templateId,
  });
});

it('explains concurrency, exposes required inputs and blocks Ready until dependencies are approved', () => {
  render(<RoadmapWorkspace initial={fixture()} />);
  expect(screen.getByRole('heading', { name: 'Nhóm 2 · Có thể song song' })).toBeInTheDocument();
  const analysis = within(screen.getByRole('article', { name: 'analysis' }));
  expect(analysis.getByText(/discovery phải Approved/)).toBeInTheDocument();
  fireEvent.change(analysis.getByLabelText('Trạng thái analysis'), { target: { value: 'Ready' } });
  fireEvent.change(analysis.getByLabelText('Ghi chú analysis'), { target: { value: 'Start' } });
  expect(analysis.getByRole('button', { name: 'Xác nhận trạng thái' })).toBeDisabled();
  expect(analysis.getByText('Brief · Bắt buộc')).toBeInTheDocument();
});

it('submits an explicit status note and preserves graph edits on conflict', async () => {
  const view = fixture();
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify({ ok: false, error: { message: 'Roadmap đã thay đổi.' } }), {
        status: 409,
      }),
  );
  vi.stubGlobal('fetch', fetch);
  render(<RoadmapWorkspace initial={view} />);
  const card = within(screen.getByRole('article', { name: 'discovery' }));
  fireEvent.change(card.getByLabelText('Trạng thái discovery'), { target: { value: 'Ready' } });
  fireEvent.change(card.getByLabelText('Ghi chú discovery'), {
    target: { value: 'Owner verified inputs' },
  });
  fireEvent.click(card.getByRole('button', { name: 'Xác nhận trạng thái' }));
  await screen.findByRole('alert');
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining('/phases/'),
    expect.objectContaining({
      body: JSON.stringify({
        action: 'transition',
        status: 'Ready',
        note: 'Owner verified inputs',
        expectedRevision: 1,
      }),
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Mở cấu trúc hiện tại' }));
  const editor = screen.getByLabelText('Cấu trúc roadmap JSON');
  const edited = JSON.stringify({ phases: testTemplate.phases, dependencies: [] });
  fireEvent.change(editor, { target: { value: edited } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu trúc roadmap' }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(editor).toHaveValue(edited);
});

it('renders archived projects as read-only and prevents template and phase writes', () => {
  const view = fixture();
  view.project.status = 'archived';
  render(<RoadmapWorkspace initial={view} />);
  expect(screen.queryByRole('button', { name: 'Xác nhận trạng thái' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Lưu template mới' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('discovery: Result')).toBeDisabled();
});
