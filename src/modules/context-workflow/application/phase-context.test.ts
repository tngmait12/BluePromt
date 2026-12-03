import { describe, expect, it } from 'vitest';
import { testProject, testRoadmap, testSources } from '../testing/workflow-fixtures';
import {
  phaseImpacts,
  buildPhasePrompt,
  digest,
  selectPhaseContext,
  type PhaseContextSources,
} from './phase-context';
import type { PhasePrompt } from '../domain/phase-context-contract';

function sources(): PhaseContextSources {
  return {
    context: {
      project: testProject,
      sourceBrief: testProject.brief,
      readiness: null,
      requirements: { confirmed: [], assumed: [], pending: [], rejected: [] },
      decisions: { Confirmed: [], Assumed: [], Pending: [], Rejected: [] },
      notes: [
        { id: 'note', itemType: 'internal', title: 'Private note', content: 'private-note-value' },
      ],
    },
    decisionVersions: new Map([['decision-id', 'v1']]),
    sources: testSources(),
    outputs: new Map(),
  };
}

describe('phase context and prompt template', () => {
  it('renders all required headings and excludes unlisted and unapproved input data', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[1]!;
    const parent = roadmap.phases[0]!;
    parent.status = 'Approved';
    parent.outputs = [
      { deliverableKey: 'result', content: 'selected upstream result' },
      { deliverableKey: 'other', content: 'unselected upstream result' },
    ];
    phase.inputs = [
      {
        key: 'result',
        label: 'Upstream result',
        required: true,
        kind: 'phase_output',
        phaseKey: parent.key,
        deliverableKey: 'result',
      },
      { key: 'prd', label: 'PRD', required: true, kind: 'document', docType: 'prd' },
      { key: 'tech', label: 'Tech Spec', required: false, kind: 'document', docType: 'tech_spec' },
    ];
    const available = sources();
    available.sources.documents = [
      {
        id: 'prd',
        version: 2,
        docType: 'prd',
        approved: true,
        stale: false,
        content: 'approved document',
      },
      {
        id: 'tech',
        version: 1,
        docType: 'tech_spec',
        approved: false,
        stale: false,
        content: 'draft-secret',
      },
      {
        id: 'extra',
        version: 1,
        docType: 'business_rules',
        approved: true,
        stale: false,
        content: 'unlisted-document',
      },
    ];
    const { payload } = selectPhaseContext(roadmap, phase, available, { decisionIds: [] });
    const { content } = buildPhasePrompt(payload, 24_000);
    expect([...content.matchAll(/^## (.+)$/gm)].map((heading) => heading[1])).toEqual([
      'Project Context',
      'Approved Requirements',
      'Confirmed Decisions',
      'Explicit Assumptions',
      'Previous Phase Outputs',
      'Dependencies and Inputs',
      'AI Role',
      'Objective',
      'Tasks',
      'Constraints and Rules',
      'Required Deliverables',
      'Output Format',
      'Acceptance Criteria',
      'Unresolved Questions',
    ]);
    expect(content).toContain('selected upstream result');
    expect(content).toContain('approved document');
    for (const excluded of [
      testProject.brief,
      'unselected upstream result',
      'draft-secret',
      'unlisted-document',
      'private-note-value',
    ])
      expect(content).not.toContain(excluded);
    expect(payload.unresolvedInputs).toEqual(['Tech Spec']);
  });

  it('marks only the selected decision and transitive dependents for review', () => {
    const roadmap = testRoadmap();
    const [root, next, last] = roadmap.phases;
    roadmap.phases.push({ ...root!, id: 'independent', key: 'independent', order: 4 });
    roadmap.dependencies[1]!.dependsOnPhaseKey = next!.key;
    const available = sources();
    available.context.decisions.Assumed.push({
      id: 'decision-id',
      status: 'Assumed',
      code: 'DEC',
      topic: 'Policy',
      text: 'Provisional',
      rationale: null,
      impact: null,
    });
    const { payload } = selectPhaseContext(roadmap, root!, available, {
      decisionIds: ['decision-id'],
    });
    const snapshot: PhasePrompt['snapshot'] = {
      id: 'snapshot',
      templateVersion: '1.0.0',
      payload,
      budget: 24_000,
      sourceDigest: digest(payload),
      estimatedTokens: 1000,
      createdAt: testProject.updatedAt,
    };
    const latest = new Map([
      [
        root!.id,
        {
          id: 'prompt',
          promptId: 'saved',
          promptVersionId: 'version',
          phaseId: root!.id,
          version: 1,
          snapshot,
        },
      ],
    ]);
    available.context.decisions.Confirmed.push({
      id: 'unrelated',
      status: 'Confirmed',
      code: 'DEC2',
      topic: 'Other',
      text: 'Unrelated',
      rationale: null,
      impact: null,
    });
    expect(phaseImpacts(roadmap, available, latest).size).toBe(0);
    available.decisionVersions = new Map([['decision-id', 'v2']]);
    expect([...phaseImpacts(roadmap, available, latest).keys()]).toEqual([
      root!.id,
      next!.id,
      last!.id,
    ]);
    expect(snapshot.payload.items.find((item) => item.sourceId === 'decision-id')).toMatchObject({
      status: 'Assumed',
      version: 'v1',
    });
  });
});
