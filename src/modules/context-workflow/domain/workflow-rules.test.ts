import { describe, expect, it } from 'vitest';
import software from '../../../../source/config/workflows/software-development.v1.json';
import registry from '../../../../source/config/specifications/registry.json';
import { workflowTemplateSchema } from './workflow-contract';
import {
  assertApplicable,
  assertCanGeneratePhasePrompt,
  assertPhaseTransition,
  phaseBlockers,
  roadmapPresentation,
  validateGraph,
} from './workflow-rules';
import { testRoadmap, testSources, testTemplate } from '../testing/workflow-fixtures';

describe('workflow template and dependency graph', () => {
  it('validates the ten default phases and existing document type identifiers', () => {
    const template = workflowTemplateSchema.parse(software);
    expect(template.phases.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(validateGraph(template)).toContainEqual(['architecture', 'ux-design']);
    for (const phase of template.phases)
      for (const input of phase.inputs)
        if (input.kind === 'document') expect(input.docType in registry).toBe(true);
    expect(() => assertApplicable(template, 'research')).toThrow('không phù hợp');
    expect(() => assertApplicable(testTemplate, 'research')).not.toThrow();
  });
  it('rejects self dependency, dangling references and duplicate edges', () => {
    for (const edge of [
      { phaseKey: 'discovery', dependsOnPhaseKey: 'discovery', reason: 'self' },
      { phaseKey: 'analysis', dependsOnPhaseKey: 'outside', reason: 'outside' },
      testTemplate.dependencies[0]!,
    ]) {
      expect(() =>
        validateGraph({ ...testTemplate, dependencies: [...testTemplate.dependencies, edge] }),
      ).toThrow();
    }
  });
  it('rejects both direct and indirect cycles, including disconnected cycles', () => {
    for (const dependency of ['analysis', 'report']) {
      expect(() =>
        validateGraph({
          ...testTemplate,
          dependencies: [
            ...testTemplate.dependencies,
            { phaseKey: 'discovery', dependsOnPhaseKey: dependency, reason: 'cycle' },
          ],
        }),
      ).toThrow(expect.objectContaining({ code: 'INVALID_DEPENDENCY_CYCLE' }));
    }
    const graph = structuredClone(testTemplate);
    graph.dependencies = [
      { phaseKey: 'analysis', dependsOnPhaseKey: 'report', reason: 'cycle' },
      { phaseKey: 'report', dependsOnPhaseKey: 'analysis', reason: 'cycle' },
    ];
    expect(() => validateGraph(graph)).toThrow(
      expect.objectContaining({ code: 'INVALID_DEPENDENCY_CYCLE' }),
    );
  });
  it('rejects duplicate phase identity/order and output inputs without a real edge/deliverable', () => {
    const graph = structuredClone(testTemplate);
    graph.phases[1]!.order = 1;
    expect(() => validateGraph(graph)).toThrow('order');
    graph.phases[1]!.order = 2;
    graph.phases[1]!.key = 'discovery';
    expect(() => validateGraph(graph)).toThrow('key');
    graph.phases[1]!.key = 'analysis';
    graph.phases[0]!.inputs.push({
      key: 'output',
      label: 'Output',
      required: true,
      kind: 'phase_output',
      phaseKey: 'analysis',
      deliverableKey: 'result',
    });
    expect(() => validateGraph(graph)).toThrow('dependency');
    graph.phases[0]!.inputs = [];
    graph.phases[1]!.inputs.push({
      key: 'output',
      label: 'Output',
      required: true,
      kind: 'phase_output',
      phaseKey: 'discovery',
      deliverableKey: 'unknown',
    });
    expect(() => validateGraph(graph)).toThrow('deliverable');
  });
});

describe('phase prerequisites and state transitions', () => {
  it('allows the explicit lifecycle only after inputs and deliverables are available', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[0]!;
    const sources = testSources();
    for (const status of ['Ready', 'Running', 'Review', 'Approved'] as const) {
      if (status === 'Review')
        phase.outputs = [{ deliverableKey: 'result', content: 'Reviewed evidence' }];
      assertPhaseTransition(roadmap, phase, status, sources);
      phase.status = status;
    }
    expect(() => assertPhaseTransition(roadmap, phase, 'Draft', sources)).toThrow();
  });
  it('rejects jumping Draft directly to approval and Review without deliverables', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[0]!;
    expect(() => assertPhaseTransition(roadmap, phase, 'Approved', testSources())).toThrow(
      expect.objectContaining({ code: 'CONFLICT_STATE' }),
    );
    phase.status = 'Running';
    expect(() => assertPhaseTransition(roadmap, phase, 'Review', testSources())).toThrow('chưa đủ');
  });
  it.each(['Draft', 'Ready', 'Running', 'Review', 'Blocked', 'Failed', 'Skipped'] as const)(
    'does not let prerequisite %s satisfy Ready or approval',
    (status) => {
      const roadmap = testRoadmap();
      roadmap.phases[0]!.status = status;
      const phase = roadmap.phases[1]!;
      expect(() => assertPhaseTransition(roadmap, phase, 'Ready', testSources())).toThrow(
        expect.objectContaining({ code: 'PREREQUISITE_NOT_MET' }),
      );
      phase.status = 'Review';
      phase.outputs = [{ deliverableKey: 'result', content: 'result' }];
      expect(() => assertPhaseTransition(roadmap, phase, 'Approved', testSources())).toThrow(
        expect.objectContaining({ code: 'PREREQUISITE_NOT_MET' }),
      );
    },
  );
  it('gates prompt creation on status, current required inputs, outputs and clarification', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[1]!;
    const sources = testSources();
    roadmap.phases[0]!.status = 'Approved';
    phase.inputs.push({
      key: 'output',
      label: 'Discovery evidence',
      kind: 'phase_output',
      phaseKey: 'discovery',
      deliverableKey: 'result',
      required: true,
    });
    expect(() => assertCanGeneratePhasePrompt(roadmap, phase, sources)).toThrow();
    phase.status = 'Ready';
    expect(() => assertCanGeneratePhasePrompt(roadmap, phase, sources)).toThrow();
    roadmap.phases[0]!.outputs = [{ deliverableKey: 'result', content: 'evidence' }];
    assertCanGeneratePhasePrompt(roadmap, phase, sources);
    sources.brief = ' ';
    expect(() => assertCanGeneratePhasePrompt(roadmap, phase, sources)).toThrow();
    sources.brief = 'brief';
    sources.clarificationBlocked = true;
    expect(() => assertCanGeneratePhasePrompt(roadmap, phase, sources)).toThrow();
  });
  it('requires confirmed requirements and a current approved document, while optional inputs do not block', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[0]!;
    const sources = testSources();
    phase.inputs.push(
      {
        key: 'req',
        label: 'Confirmed requirements',
        kind: 'confirmed_requirements',
        required: true,
      },
      { key: 'prd', label: 'PRD', kind: 'document', docType: 'prd', required: true },
      {
        key: 'optional',
        label: 'Optional',
        kind: 'document',
        docType: 'optional',
        required: false,
      },
    );
    sources.confirmedRequirementCount = 0;
    expect(phaseBlockers(roadmap, phase, sources)).toHaveLength(2);
    sources.confirmedRequirementCount = 1;
    const doc = {
      id: 'doc',
      docType: 'prd',
      version: 1,
      approved: false,
      stale: false,
      content: 'PRD',
    };
    sources.documents = [doc];
    expect(phaseBlockers(roadmap, phase, sources)).toHaveLength(1);
    doc.approved = true;
    doc.stale = true;
    expect(phaseBlockers(roadmap, phase, sources)).toHaveLength(1);
    doc.stale = false;
    expect(phaseBlockers(roadmap, phase, sources)).toHaveLength(0);
  });
  it('supports failure, blocking, revision and skip without silently approving anything', () => {
    const roadmap = testRoadmap();
    const phase = roadmap.phases[0]!;
    for (const status of [
      'Blocked',
      'Ready',
      'Running',
      'Failed',
      'Ready',
      'Running',
      'Review',
      'Running',
    ] as const) {
      phase.outputs = [{ deliverableKey: 'result', content: 'evidence' }];
      assertPhaseTransition(roadmap, phase, status, testSources());
      phase.status = status;
    }
    phase.status = 'Draft';
    assertPhaseTransition(roadmap, phase, 'Skipped', testSources());
    phase.status = 'Skipped';
    assertPhaseTransition(roadmap, phase, 'Draft', testSources());
  });
  it('explains independent parallel phases and sequential edges', () => {
    const roadmap = testRoadmap();
    const result = roadmapPresentation(roadmap, testSources());
    expect(result.layers[1]).toMatchObject({
      phaseKeys: ['analysis', 'report'],
      explanation: expect.stringContaining('song song'),
    });
    expect(result.phases.find((p) => p.key === 'analysis')!.blockers.join()).toContain('discovery');
  });
});
