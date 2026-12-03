// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PhaseDetail } from '@/modules/context-workflow/application/workflow-service';
import type { PhaseRuns } from '@/modules/context-workflow/domain/durable-workflow';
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
        artifact: {
          id: 'output-v3',
          phaseId: phase.id,
          projectId: testProject.id,
          ownerId: '00000000-0000-4000-8000-000000000099',
          version: 3,
          sourceExecutionId: null,
          type: 'phase_deliverables',
          mediaType: 'text/markdown',
          reviewStatus: 'pending_review',
        },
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

it('submits reviewed deliverables with the durable draft execution as their source', async () => {
  const initial = awaitingReview();
  const phase = { ...initial.phase, status: 'Running' as const };
  const prompt = {
    id: 'phase-prompt',
    phaseId: phase.id,
    promptId: 'saved-prompt',
    promptVersionId: 'saved-version',
    version: 1,
    snapshot: {
      id: 'snapshot',
      templateVersion: '1.0.0',
      sourceDigest: 'digest',
      budget: 24000,
      estimatedTokens: 1000,
      createdAt: testProject.updatedAt,
      payload: {
        selection: { decisionIds: [] },
        phase,
        workflowTemplate: 'research',
        dependencies: [],
        items: [],
        unresolvedInputs: [],
      },
    },
  };
  const initialRuns: PhaseRuns = {
    enabled: true,
    runs: [
      {
        id: 'run',
        generation: 1,
        version: 1,
        phasePromptId: prompt.id,
        status: 'awaiting_approval',
        step: 'approval',
        model: { provider: 'openai', modelId: 'gpt-4o' },
        deadlineAt: testProject.updatedAt,
        nextAttemptAt: null,
        errorCode: null,
        steps: [{ key: 'approval', status: 'waiting', attempts: 0, completedAt: null }],
        trace: [],
        artifact: {
          id: 'run',
          ownerId: 'owner',
          projectId: testProject.id,
          phaseId: phase.id,
          version: 1,
          type: 'execution_markdown',
          mediaType: 'text/markdown',
          sourceExecutionId: 'durable-execution',
          reference: '/executions/durable-execution',
          reviewStatus: 'draft',
        },
      },
    ],
  };
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
    Response.json({ ok: true, data: String(url).endsWith('/runs') ? initialRuns : initial }),
  );
  vi.stubGlobal('fetch', fetch);
  render(
    <PhaseWorkspace
      initial={{ ...initial, phase, prompts: [prompt], outputs: [] }}
      initialRuns={initialRuns}
    />,
  );
  expect(screen.getByText('Chờ chủ project duyệt')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem bản nháp Markdown v1' })).toHaveAttribute(
    'href',
    '/executions/durable-execution',
  );
  fireEvent.change(screen.getByLabelText('Result'), { target: { value: '# Edited artifact' } });
  fireEvent.change(screen.getByLabelText('Ghi chú thao tác'), {
    target: { value: 'Owner checked' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt' }));
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/outputs$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          phasePromptId: prompt.id,
          outputs: [{ deliverableKey: 'result', content: '# Edited artifact' }],
          note: 'Owner checked',
          executionId: 'durable-execution',
          expectedRevision: initial.revision,
        }),
      }),
    ),
  );
});
