import { describe, expect, it } from 'vitest';
import {
  digest,
  documentTypes,
  getSpecificationTemplate,
  nextReviewStatus,
  type SpecificationSource,
  specificationProviderOutput,
} from './specification-contract';
import {
  assembleSpecification,
  validSection,
  type SpecificationContext,
} from './specification-content';

describe('specification templates and traceability', () => {
  it.each([
    ['draft', 'reviewed', null],
    ['reviewed', null, 'approved'],
    ['approved', null, null],
    ['legacy_unknown', null, null],
  ] as const)('allows only explicit review transitions from %s', (current, reviewed, approved) => {
    expect(nextReviewStatus(current, 'review')).toBe(reviewed);
    expect(nextReviewStatus(current, 'approve')).toBe(approved);
  });

  it('derives distinct IDs and snapshot values only from cited sources across sections', () => {
    const source = (
      sourceType: SpecificationSource['sourceType'],
      ref: string,
    ): SpecificationSource => ({
      ref,
      sourceType,
      sourceId: crypto.randomUUID(),
      code: ref,
      value: ref,
      sourceStatus: 'confirmed',
      field: 'description',
      category: 'functional',
      valueDigest: digest(ref),
    });
    const requirement = source('requirement', 'req');
    const decision = source('decision', 'dec');
    const unused = source('requirement', 'unused');
    const template = getSpecificationTemplate('prd');
    const context: SpecificationContext = {
      sources: [unused, requirement, decision],
      briefRevision: 2,
      contextDigest: digest('context'),
      readiness: { globalBlock: false, blockedIds: [], unresolvedScope: false, questionIds: [] },
    };
    const payload = assembleSpecification(
      template,
      'vi',
      context,
      template.sections.map(({ key }) => ({
        key,
        blocks: [
          {
            groupKey: key,
            role: 'item',
            content: { kind: 'confirmed_fact', ref: requirement.ref },
          },
          {
            groupKey: key,
            role: 'item',
            content: {
              kind: 'recommendation',
              proposalMd: 'Consider alternatives.',
              refs: [decision.ref, requirement.ref],
            },
          },
        ],
      })),
    );
    expect(payload.requirementIds).toEqual([requirement.sourceId]);
    expect(payload.decisionIds).toEqual([decision.sourceId]);
    expect(payload.sources).toEqual([requirement, decision]);
    requirement.value = 'later edit';
    expect(payload.sources[0]?.value).toBe('req');
  });
  it('loads a distinct registered task for each of the eight document types', () => {
    const templates = documentTypes.map(getSpecificationTemplate);
    expect(templates).toHaveLength(8);
    expect(new Set(templates.map(({ taskId }) => taskId)).size).toBe(8);
    expect(digest({ b: 2, a: 1 })).toBe(digest({ a: 1, b: 2 }));
  });

  it('rejects model-supplied review metadata at the wire boundary', () => {
    expect(
      specificationProviderOutput.safeParse({
        result: {
          outcome: 'generated',
          sections: [{ key: 'scope', blocks: [] }],
          reviewStatus: 'approved',
        },
      }).success,
    ).toBe(false);
  });

  it('requires an allowed, confirmed source for facts and corroboration for recommendations', () => {
    const config = getSpecificationTemplate('prd').sections.find(({ key }) => key === 'scope')!;
    const context: SpecificationContext = {
      sources: [
        {
          ref: 'valid',
          sourceType: 'requirement',
          sourceId: '1f1d757c-854e-4c52-ac58-30b084ce49e5',
          field: 'description',
          code: 'REQ-1',
          sourceStatus: 'confirmed',
          category: 'functional',
          value: 'Export the reading list.',
          valueDigest: digest('Export the reading list.'),
        },
        {
          ref: 'pending',
          sourceType: 'decision',
          sourceId: '184c1299-c99f-4370-ab2d-ebf71cad2851',
          field: 'topic',
          code: 'DEC-1',
          sourceStatus: 'pending',
          category: null,
          value: 'Export format',
          valueDigest: digest('Export format'),
        },
      ],
      readiness: { globalBlock: false, blockedIds: [], unresolvedScope: false, questionIds: [] },
      contextDigest: '',
      briefRevision: 1,
    };
    const fact = {
      groupKey: 'scope',
      role: 'item',
      content: { kind: 'confirmed_fact' as const, ref: 'valid' },
    };
    expect(validSection({ key: 'scope', blocks: [fact] }, config, context)).toBe(true);
    for (const ref of ['pending', 'out-of-scope']) {
      expect(
        validSection(
          { key: 'scope', blocks: [{ ...fact, content: { ...fact.content, ref } }] },
          config,
          context,
        ),
      ).toBe(false);
    }
    const recommendation = {
      groupKey: 'scope',
      role: 'item',
      content: {
        kind: 'recommendation' as const,
        proposalMd: 'The service supports 10,000 users.',
        refs: ['valid'],
      },
    };
    expect(validSection({ key: 'scope', blocks: [fact, recommendation] }, config, context)).toBe(
      false,
    );
  });
});
