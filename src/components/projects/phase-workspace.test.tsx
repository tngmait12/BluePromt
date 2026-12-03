// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PhaseDetail } from '@/modules/context-workflow/application/workflow-service';
import { testProject, testRoadmap } from '@/modules/context-workflow/testing/workflow-fixtures';
import { PhaseWorkspace } from './phase-workspace';

function awaitingReview(): PhaseDetail {
  const phase = { ...testRoadmap().phases[0]!, status: 'Review' as const };
  return {
    project: testProject,
    phase,
    revision: 6,
    archived: false,
    blockers: [],
    reviewReasons: [],
    prompts: [],
    executions: [],
    options: { requirements: [], decisions: [] },
    outputs: [
      {
        id: 'output-v3',
        phaseId: phase.id,
        phasePromptId: 'phase-prompt',
        version: 3,
        executionId: null,
        deliverables: [{ deliverableKey: 'result', content: 'Review me' }],
        approval: null,
        createdAt: testProject.updatedAt,
      },
    ],
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('requires an explicit note and submits review for the displayed version', async () => {
  const initial = awaitingReview();
  const fetch = vi.fn<typeof globalThis.fetch>(async () =>
    Response.json({ ok: true, data: initial }),
  );
  vi.stubGlobal('fetch', fetch);
  render(<PhaseWorkspace initial={initial} />);
  expect(screen.getByText('Review me')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Duyệt output' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Ghi chú thao tác'), {
    target: { value: 'Please revise evidence' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu sửa' }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/approve$/),
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        outputId: 'output-v3',
        decision: 'changes_requested',
        note: 'Please revise evidence',
        expectedRevision: 6,
      }),
    }),
  );
});

it('blocks approval when sources have changed and keeps revision feedback available', () => {
  render(
    <PhaseWorkspace initial={{ ...awaitingReview(), reviewReasons: ['Nguồn đã thay đổi.'] }} />,
  );
  fireEvent.change(screen.getByLabelText('Ghi chú thao tác'), {
    target: { value: 'Recheck context' },
  });
  expect(screen.getByRole('button', { name: 'Duyệt output' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Yêu cầu sửa' })).toBeEnabled();
  expect(screen.getByText('Nguồn đã thay đổi.')).toBeInTheDocument();
});
