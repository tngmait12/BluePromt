import type { ProjectContext } from './workspace-repository';
import type { ProjectAnalysis } from './workspace-model';
import {
  digest,
  specificationPayload,
  type SpecificationBlocker,
  type SpecificationPayload,
  type SpecificationSection,
  type SpecificationSource,
  type SpecificationTemplate,
} from './specification-contract';

type GenerationContext = {
  context: ProjectContext;
  candidates: ProjectAnalysis['requirements'];
};

export function projectSpecificationContext({ context, candidates }: GenerationContext) {
  const sources: SpecificationSource[] = [];
  function add(
    sourceType: SpecificationSource['sourceType'],
    sourceId: string,
    field: string,
    value: string,
    category: string | null,
    sourceStatus: SpecificationSource['sourceStatus'] = null,
    code: string | null = null,
  ) {
    if (!value.trim()) return;
    sources.push({
      ref: [sourceType, sourceId, field].join(':'),
      sourceType,
      sourceId,
      field,
      value,
      category,
      sourceStatus,
      code,
      valueDigest: digest(value),
    });
  }
  const { project } = context;
  add('brief', project.id, 'brief', project.brief, null);
  for (const [field, value] of Object.entries(project.briefDetails)) {
    const category =
      {
        goals: 'goal',
        vision: 'goal',
        targetUsers: 'actor',
        constraints: 'constraint',
        platforms: 'constraint',
        description: 'context',
      }[field] ?? null;
    add('brief', project.id, field, Array.isArray(value) ? value.join('\n') : value, category);
  }
  for (const status of ['confirmed', 'assumed', 'pending'] as const) {
    for (const requirement of context.requirements[status]) {
      const evidenceCategory =
        requirement.priority === 'wont' ? 'excluded_scope' : requirement.category;
      add(
        'requirement',
        requirement.id,
        'description',
        requirement.description,
        evidenceCategory,
        status,
        requirement.code,
      );
    }
  }
  for (const [original, status] of [
    ['Confirmed', 'confirmed'],
    ['Assumed', 'assumed'],
    ['Pending', 'pending'],
  ] as const) {
    for (const decision of context.decisions[original]) {
      add('decision', decision.id, 'text', decision.text, null, status, decision.code);
      add(
        'decision',
        decision.id,
        'topic',
        decision.topic,
        null,
        status === 'pending' ? status : null,
        decision.code,
      );
      if (decision.rationale)
        add('decision', decision.id, 'rationale', decision.rationale, null, status, decision.code);
      if (decision.impact)
        add('decision', decision.id, 'impact', decision.impact, null, status, decision.code);
    }
  }
  for (const note of context.notes) {
    add('note', note.id, 'content', note.content, null);
    add('note', note.id, 'title', note.title, null);
  }
  sources.sort((left, right) => left.ref.localeCompare(right.ref));
  const affected = new Set(context.readiness?.blockedRequirementCodes);
  const blockedIds = candidates
    .filter((candidate) => affected.has(candidate.code) && candidate.requirementId)
    .map((candidate) => candidate.requirementId!);
  const readiness = {
    globalBlock: context.readiness?.globalBlock ?? false,
    blockedIds,
    unresolvedScope: affected.size > blockedIds.length,
    questionIds: context.readiness?.blockingQuestionIds ?? [],
  };
  return {
    sources,
    readiness,
    briefRevision: project.briefRevision,
    contextDigest: digest({
      name: project.name,
      revision: project.briefRevision,
      sources,
      readiness,
    }),
  };
}

export type SpecificationContext = ReturnType<typeof projectSpecificationContext>;
type SectionConfig = SpecificationTemplate['sections'][number];

export function sectionSources(config: SectionConfig, context: SpecificationContext) {
  return context.sources.filter((source) => {
    if (source.sourceType === 'requirement')
      return source.category === 'excluded_scope' || config.categories.includes(source.category!);
    if (source.sourceType === 'brief')
      return source.field === 'brief' || config.briefFields.includes(source.field);
    return true;
  });
}

function covers(input: string, source: SpecificationSource) {
  return (
    source.sourceStatus !== 'pending' &&
    source.category !== null &&
    input.split('|').includes(source.category)
  );
}

export function preflight(
  config: SectionConfig,
  context: SpecificationContext,
  locale: 'vi' | 'en',
): SpecificationBlocker[] {
  const sources = sectionSources(config, context);
  const { readiness } = context;
  const impacted = sources.filter(
    (source) =>
      source.sourceType === 'requirement' && readiness.blockedIds.includes(source.sourceId),
  );
  if (
    readiness.globalBlock ||
    impacted.length ||
    (readiness.unresolvedScope && readiness.questionIds.length)
  ) {
    return [
      {
        sectionKey: config.key,
        inputKey: 'analysis_readiness',
        reason: 'unresolved_decision',
        question: config.question[locale],
        refs: impacted.slice(0, 12).map(({ ref }) => ref),
        questionIds: readiness.questionIds,
      },
    ];
  }
  return config.requiredInputs
    .filter((input) => !sources.some((source) => covers(input, source)))
    .map((input) => ({
      sectionKey: config.key,
      inputKey: input,
      reason: 'missing_input',
      question: config.question[locale],
      refs: [],
    }));
}

export function blockRefs({ content }: SpecificationSection['blocks'][number]) {
  return 'ref' in content ? [content.ref] : content.refs;
}

// Numeric commitments belong in verbatim sources. Questions may ask for an unset value.
const unsupportedProse =
  /\p{N}|\b(?:guarantees?|certified|compliant|supports|can handle|meets)\b|cam kết|đạt chuẩn|đã tuân thủ|có khả năng|chịu tải/iu;
const proseQuestion = /^[^.!?]*\?$/u;

export function validSection(
  section: SpecificationSection,
  config: SectionConfig,
  context: SpecificationContext,
) {
  const allowed = new Map(sectionSources(config, context).map((source) => [source.ref, source]));
  const grounded: SpecificationSource[] = [];
  const rolesByGroup = new Map<string, Set<string>>();
  for (const item of section.blocks) {
    const { content, role, groupKey } = item;
    if (!config.roles.includes(role) || !blockRefs(item).every((ref) => allowed.has(ref)))
      return false;
    if (
      content.kind === 'pending_decision' &&
      (!proseQuestion.test(content.question) || unsupportedProse.test(content.question))
    )
      return false;
    if (
      content.kind === 'recommendation' &&
      (unsupportedProse.test(content.proposalMd) ||
        !content.refs.some((ref) => allowed.get(ref)?.sourceStatus !== 'pending'))
    )
      return false;
    if ('ref' in content) {
      const source = allowed.get(content.ref)!;
      if (
        content.kind === 'confirmed_fact'
          ? source.sourceStatus !== 'confirmed'
          : source.sourceStatus !== 'assumed' && source.sourceStatus !== null
      )
        return false;
      grounded.push(source);
      const roles = rolesByGroup.get(groupKey) ?? new Set<string>();
      roles.add(role);
      rolesByGroup.set(groupKey, roles);
    }
  }
  if (
    config.roles.length > 1 &&
    section.blocks.some(
      ({ groupKey }) => !config.roles.every((role) => rolesByGroup.get(groupKey)?.has(role)),
    )
  )
    return false;
  return config.requiredInputs.every((input) => grounded.some((source) => covers(input, source)));
}

export function validBlocker(
  blocker: SpecificationBlocker,
  config: SectionConfig,
  context: SpecificationContext,
) {
  const allowed = new Set(sectionSources(config, context).map(({ ref }) => ref));
  return (
    proseQuestion.test(blocker.question) &&
    !unsupportedProse.test(blocker.question) &&
    blocker.refs.every((ref) => allowed.has(ref)) &&
    (blocker.reason !== 'conflicting_sources' || new Set(blocker.refs).size >= 2)
  );
}

export function assembleSpecification(
  template: SpecificationTemplate,
  locale: 'vi' | 'en',
  context: SpecificationContext,
  sections: SpecificationSection[],
) {
  const refs = new Set(sections.flatMap((section) => section.blocks.flatMap(blockRefs)));
  const sources = context.sources.filter(({ ref }) => refs.has(ref));
  const ids = (type: SpecificationSource['sourceType']) => [
    ...new Set(
      sources.filter((source) => source.sourceType === type).map(({ sourceId }) => sourceId),
    ),
  ];
  return specificationPayload.parse({
    schemaVersion: template.schemaVersion,
    docType: template.docType,
    locale,
    templateVersion: template.templateVersion,
    sharedVersion: template.sharedVersion,
    configDigest: template.configDigest,
    briefRevision: context.briefRevision,
    contextDigest: context.contextDigest,
    sections: template.sections.map(({ key }) => sections.find((section) => section.key === key)),
    sources,
    requirementIds: ids('requirement'),
    decisionIds: ids('decision'),
  });
}

function markdownLiteral(value: string) {
  return value.replace(/[\\!#$%&()*+.<=>[\]^_{}|~:]/g, '\\$&').replace(/\r?\n/g, ' ');
}

export function renderSpecification(
  template: SpecificationTemplate,
  payload: SpecificationPayload,
) {
  const { locale } = payload;
  const sources = new Map(payload.sources.map((source) => [source.ref, source]));
  const labels = template.settings.labels[locale];
  const types =
    locale === 'vi'
      ? { brief: 'Brief', note: 'Ghi chú', requirement: 'Yêu cầu', decision: 'Quyết định' }
      : { brief: 'Brief', note: 'Note', requirement: 'Requirement', decision: 'Decision' };
  return (
    [
      '# ' + template.title[locale],
      ...template.sections.map((config, index) => {
        const blocks = payload.sections[index]!.blocks;
        return [
          '## ' + config.heading[locale],
          ...blocks.map((item) => {
            const { content } = item;
            const refs = blockRefs(item).map((ref) => sources.get(ref)!);
            const citation = refs
              .map((source) => types[source.sourceType] + ' ' + (source.code ?? source.sourceId))
              .join(', ');
            const prose =
              'ref' in content
                ? refs[0]!.value
                : content.kind === 'recommendation'
                  ? content.proposalMd
                  : content.question;
            const role = item.role === 'item' ? '' : ' · ' + item.groupKey + ' / ' + item.role;
            return (
              '- **' +
              labels[content.kind] +
              '**' +
              markdownLiteral(role) +
              ' · ' +
              markdownLiteral(prose) +
              (citation ? ' (' + markdownLiteral(citation) + ')' : '')
            );
          }),
        ].join('\n');
      }),
    ].join('\n\n') + '\n'
  );
}
