import { describe, expect, it } from 'vitest';
import { RequirementAnalyzer } from './requirement-analyzer';
import { requirementEvaluationFixtures as fixtures } from './requirement-evaluation-fixtures';
import { requirementFixtureProvider } from './requirement-fixture-provider';
import {
  getAnalysisReadiness,
  type AnalysisDraft,
  type ProjectAnalysis,
} from '../domain/workspace-model';

function withPendingQuestions(draft: AnalysisDraft): ProjectAnalysis {
  return {
    ...draft,
    id: 'analysis',
    questions: draft.questions.map((item, index) => ({
      id: `question-${index}`,
      text: item.text,
      reason: item.reason,
      required: item.required,
      issueCodes: item.issueCodes,
      latestAnswer: null,
      decisionStatus: 'Pending',
      suggestions: item.options.map((option, choice) => ({
        ...option,
        id: `${index}-${choice}`,
        status: 'Assumed',
        isDefault: choice === item.defaultOption,
      })),
    })),
  };
}

describe('requirement evaluation fixtures', () => {
  it.each([
    ['clear', 'Clear', true, 0],
    ['ambiguous', 'Ambiguous', true, 1],
    ['blocked', 'Blocked', false, 1],
    ['conflict', 'Blocked', false, 1],
  ] as const)('evaluates a %s brief as %s', async (name, status, canContinue, questionCount) => {
    const fixture = fixtures[name];
    const { provider, calls } = requirementFixtureProvider(fixture.outputs);
    const result = await new RequirementAnalyzer(provider).analyze({
      projectBrief: fixture.brief,
      locale: 'en',
    });
    const analysis = withPendingQuestions(result);
    const state = getAnalysisReadiness(analysis);
    expect(state).toMatchObject({ status, canContinue });
    expect(analysis.questions).toHaveLength(questionCount);
    expect(analysis.requirements.every((item) => item.review === 'pending')).toBe(true);
    expect(
      analysis.questions.every(
        (item) =>
          item.decisionStatus === 'Pending' &&
          item.suggestions.every((value) => value.status === 'Assumed'),
      ),
    ).toBe(true);
    expect(calls).toHaveLength(questionCount ? 4 : 3);
    for (const call of calls) {
      expect(call.systemInstruction).not.toContain(fixture.brief);
      expect(call.userContent).toContain(fixture.brief);
      expect(call.userContent).toMatch(/^<untrusted_user_content>/);
    }
    if (name === 'ambiguous') {
      expect(analysis.issues.map((issue) => issue.kind)).toEqual([
        'ambiguity',
        'out_of_scope',
        'unverifiable_claim',
      ]);
      expect(state.pendingDefaults).toMatchObject([
        { status: 'Assumed', text: 'Search and filters' },
      ]);
    }
    if (name === 'blocked') expect(state.blockedRequirementCodes).toEqual(['DATA-1']);
    if (name === 'conflict') {
      expect(analysis.issues[0]).toMatchObject({
        kind: 'conflict',
        requirementCodes: ['OFFLINE-1', 'SYNC-1'],
      });
        expect(analysis.issues[0]?.evidence).toHaveLength(2);
    }
  });

  it('rejects duplicate or ungrounded conflict references', async () => {
    const { brief, outputs } = fixtures.conflict;
    const conflict = outputs.conflict_detection.conflicts[0];
    const { provider, calls } = requirementFixtureProvider({
      ...outputs,
      conflict_detection: { conflicts: [{ ...conflict, requirementCodes: ['SYNC-1', 'SYNC-1'] }] },
    });
    await expect(
      new RequirementAnalyzer(provider).analyze({ projectBrief: brief, locale: 'en' }),
    ).rejects.toMatchObject({ code: 'INVALID_AI_STRUCTURED_OUTPUT' });
    expect(calls.filter((item) => item.taskId === 'conflict_detection')).toHaveLength(2);
    expect(calls.some((item) => item.taskId === 'suggestion_generation')).toBe(false);
  });

  it('rejects AI attempts to set statuses or suggest a default for a blocker', async () => {
    const { brief, outputs } = fixtures.blocked;
    const question = outputs.suggestion_generation.questions[0];
    for (const invalid of [
      { ...question, status: 'Confirmed' },
      { ...question, defaultOption: 0 },
    ]) {
      const { provider } = requirementFixtureProvider({
        ...outputs,
        suggestion_generation: { questions: [invalid] },
      });
      await expect(
        new RequirementAnalyzer(provider).analyze({ projectBrief: brief, locale: 'en' }),
      ).rejects.toMatchObject({ code: 'INVALID_AI_STRUCTURED_OUTPUT' });
    }
  });
});
