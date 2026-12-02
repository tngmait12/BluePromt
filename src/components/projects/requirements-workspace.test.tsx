// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAnalysisReadiness,
  type Project,
  type ProjectAnalysis,
  type WorkspaceState,
} from '@/modules/workspace/domain/workspace-model';
import { emptyBriefDetails } from '@/modules/workspace/domain/project-planner';
import { RequirementsWorkspace } from './requirements-workspace';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const project: Project = {
  id: 'project',
  name: 'Books',
  brief: 'Show the library catalog.',
  briefDetails: emptyBriefDetails,
  briefRevision: 1,
  status: 'active',
  archivedAt: null,
  updatedAt: '2026-12-02T08:00:00Z',
};

function workspace(required: boolean): WorkspaceState {
  const analysis: ProjectAnalysis = {
    id: 'analysis',
    requirements: [],
    tasks: [],
    issues: [
      {
        code: 'ISSUE-1',
        kind: 'ambiguity',
        summary: 'Catalog navigation is unclear',
        reason: 'The first screen changes.',
        importance: required ? 'critical' : 'material',
        impact: 'user_journey',
        evidence: ['Show the library catalog.'],
        requirementCodes: [],
      },
    ],
    questions: [
      {
        id: 'question',
        text: 'How should readers find books?',
        reason: 'This defines navigation.',
        required,
        issueCodes: ['ISSUE-1'],
        decisionStatus: 'Pending',
        latestAnswer: null,
        suggestions: [
          {
            id: 'search',
            text: 'Search and filters',
            pros: 'Works well on mobile',
            cons: 'Requires typing',
            isDefault: !required,
            status: 'Assumed',
          },
        ],
      },
    ],
  };
  return { project, analysis, requirements: [], readiness: getAnalysisReadiness(analysis) };
}

const success = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Workspace clarification actions', () => {
  it('previews the optional assumption and uses it only after clicking continue', async () => {
    const initial = workspace(false);
    const updated = workspace(false);
    const question = updated.analysis!.questions[0]!;
    question.latestAnswer = {
      id: 'answer',
      actorUserId: 'owner',
      createdAt: project.updatedAt,
      text: 'Search and filters',
      status: 'Assumed',
    };
    question.decisionStatus = 'Assumed';
    updated.readiness = getAnalysisReadiness(updated.analysis!);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        success({
          analysisId: 'analysis',
          readiness: updated.readiness,
          context: { confirmed: [], assumedRequirements: [], openIssues: updated.analysis!.issues },
        }),
      )
      .mockResolvedValueOnce(success(updated));
    vi.stubGlobal('fetch', fetch);

    render(<RequirementsWorkspace initial={initial} />);
    expect(
      within(screen.getByRole('list', { name: 'Giả định mặc định nếu tiếp tục' })).getByText(
        /Assumed nếu áp dụng · Search and filters/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận câu trả lời' })).toBeDisabled();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục với giả định' }));
    expect(await screen.findByRole('list', { name: 'Giả định đang dùng' })).toHaveTextContent(
      'Assumed · Search and filters',
    );
    expect(fetch).toHaveBeenCalledWith(
      '/api/projects/project/clarifications/continue',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ analysisId: 'analysis', useDefaults: true }),
      }),
    );
  });

  it('waits for explicit confirmation on a required question', async () => {
    const initial = workspace(true);
    const updated = workspace(true);
    const question = updated.analysis!.questions[0]!;
    question.latestAnswer = {
      id: 'answer',
      actorUserId: 'owner',
      createdAt: project.updatedAt,
      text: 'Search and filters',
      status: 'Confirmed',
    };
    question.decisionStatus = 'Confirmed';
    updated.readiness = getAnalysisReadiness(updated.analysis!);
    const fetch = vi.fn().mockResolvedValueOnce(success(updated));
    vi.stubGlobal('fetch', fetch);

    render(<RequirementsWorkspace initial={initial} />);
    expect(screen.queryByRole('button', { name: /^Tiếp tục/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Search and filters/ }));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận câu trả lời' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled());
    expect(fetch).toHaveBeenCalledWith(
      '/api/projects/project/clarifications/question/answer',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          resolutionStatus: 'Confirmed',
          expectedAnswerId: null,
          suggestionId: 'search',
        }),
      }),
    );
  });
});
