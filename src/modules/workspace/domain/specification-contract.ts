import { createHash } from 'node:crypto';
import { z } from 'zod/v4';
import registry from '../../../../source/config/specifications/registry.json';
import shared from '../../../../source/config/specifications/shared/1.0.0/generation.json';
import prd from '../../../../source/config/specifications/templates/prd/1.0.0/template.json';
import functional_spec from '../../../../source/config/specifications/templates/functional_spec/1.0.0/template.json';
import business_rules from '../../../../source/config/specifications/templates/business_rules/1.0.0/template.json';
import user_stories from '../../../../source/config/specifications/templates/user_stories/1.0.0/template.json';
import tech_spec from '../../../../source/config/specifications/templates/tech_spec/1.0.0/template.json';
import architecture_overview from '../../../../source/config/specifications/templates/architecture_overview/1.0.0/template.json';
import database_design_brief from '../../../../source/config/specifications/templates/database_design_brief/1.0.0/template.json';
import api_contract_brief from '../../../../source/config/specifications/templates/api_contract_brief/1.0.0/template.json';

export const documentTypes = [
  'prd',
  'functional_spec',
  'business_rules',
  'user_stories',
  'tech_spec',
  'architecture_overview',
  'database_design_brief',
  'api_contract_brief',
] as const;
export const documentTypeSchema = z.enum(documentTypes);
export type DocumentType = z.infer<typeof documentTypeSchema>;
export function nextReviewStatus(current: string, action: 'review' | 'approve') {
  if (current === 'draft' && action === 'review') return 'reviewed';
  if (current === 'reviewed' && action === 'approve') return 'approved';
  return null;
}
const label = z.strictObject({ vi: z.string().min(1), en: z.string().min(1) });
const key = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const locale = z.enum(['vi', 'en']);
const templateSchema = z.strictObject({
  docType: documentTypeSchema,
  templateVersion: version,
  sharedVersion: version,
  schemaVersion: z.literal(1),
  title: label,
  sections: z
    .array(
      z.strictObject({
        key,
        heading: label,
        instruction: z.string().min(1),
        categories: z.array(key),
        briefFields: z.array(z.string()),
        requiredInputs: z.array(z.string().regex(/^[a-z_]+(?:\|[a-z_]+)*$/)),
        question: label,
        roles: z.array(key).min(1),
      }),
    )
    .min(1)
    .max(12),
});

export function digest(value: unknown) {
  const canonical = JSON.stringify(value, (_key, entry: unknown) =>
    entry !== null && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([left], [right]) =>
            left < right ? -1 : left > right ? 1 : 0,
          ),
        )
      : entry,
  );
  return createHash('sha256').update(canonical).digest('hex');
}

const configFiles = {
  prd: [prd],
  functional_spec: [functional_spec],
  business_rules: [business_rules],
  user_stories: [user_stories],
  tech_spec: [tech_spec],
  architecture_overview: [architecture_overview],
  database_design_brief: [database_design_brief],
  api_contract_brief: [api_contract_brief],
};
const sharedFiles = new Map([['1.0.0', shared]]);
const templates = new Map(
  documentTypes.map((type) => {
    const entry = registry[type];
    const versions = new Map(
      configFiles[type].map((file) => {
        const template = templateSchema.parse(file);
        const settings = sharedFiles.get(template.sharedVersion);
        if (
          template.docType !== type ||
          !settings ||
          new Set(template.sections.map((section) => section.key)).size !== template.sections.length
        )
          throw new Error('Invalid specification template: ' + type);
        return [
          template.templateVersion,
          {
            ...template,
            taskId: entry.taskId,
            settings,
            configDigest: digest({ template, settings }),
          },
        ];
      }),
    );
    if (
      !versions.has(entry.activeVersion) ||
      versions.size !== configFiles[type].length ||
      versions.size !== entry.availableVersions.length ||
      !entry.availableVersions.every((available) => versions.has(available))
    ) {
      throw new Error('Invalid specification template registry: ' + type);
    }
    return [type, versions];
  }),
);

export function getSpecificationTemplate(type: DocumentType) {
  return templates.get(type)!.get(registry[type].activeVersion)!;
}
export function findSpecificationTemplate(
  type: DocumentType,
  version: string,
  configDigest: string,
) {
  const template = templates.get(type)?.get(version);
  return template?.configDigest === configDigest ? template : undefined;
}
export type SpecificationTemplate = ReturnType<typeof getSpecificationTemplate>;
export function listSpecificationTemplates() {
  return {
    active: documentTypes.map(getSpecificationTemplate),
    available: [...templates.values()].flatMap((versions) => [...versions.values()]),
  };
}

const text = z.string().trim().min(1).max(shared.maxChars);
const ref = z.string().min(1).max(160);
const refs = z.array(ref).max(12);
const content = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('confirmed_fact'), ref }),
  z.strictObject({ kind: z.literal('assumption'), ref }),
  z.strictObject({ kind: z.literal('pending_decision'), question: text, refs }),
  z.strictObject({ kind: z.literal('recommendation'), proposalMd: text, refs: refs.min(1) }),
]);
export const specificationBlock = z.strictObject({ groupKey: key, role: key, content });
export const specificationSection = z.strictObject({
  key,
  blocks: z.array(specificationBlock).max(shared.maxBlocks),
});
export const specificationBlocker = z.strictObject({
  sectionKey: key,
  inputKey: z.string().min(1).max(120),
  reason: z.enum(['missing_input', 'unresolved_decision', 'conflicting_sources']),
  question: text,
  refs,
});
export const specificationOutput = z.discriminatedUnion('outcome', [
  z.strictObject({
    outcome: z.literal('generated'),
    sections: z.array(specificationSection).min(1).max(12),
  }),
  z.strictObject({
    outcome: z.literal('blocked'),
    blockers: z.array(specificationBlocker).min(1).max(40),
  }),
]);
export const specificationProviderOutput = z.strictObject({ result: specificationOutput });
export const specificationSource = z.strictObject({
  ref,
  sourceType: z.enum(['brief', 'note', 'requirement', 'decision']),
  sourceId: z.uuid(),
  code: z.string().nullable(),
  field: z.string(),
  sourceStatus: z.enum(['confirmed', 'assumed', 'pending']).nullable(),
  category: z.string().nullable(),
  value: z.string().min(1),
  valueDigest: z.string().length(64),
});
export const specificationPayload = z.strictObject({
  schemaVersion: z.literal(1),
  docType: documentTypeSchema,
  locale,
  templateVersion: version,
  sharedVersion: version,
  configDigest: z.string().length(64),
  briefRevision: z.number().int().positive(),
  contextDigest: z.string().length(64),
  sections: z.array(specificationSection).min(1).max(12),
  sources: z.array(specificationSource),
  requirementIds: z.array(z.uuid()),
  decisionIds: z.array(z.uuid()),
});
export const expectedHead = z.strictObject({
  expectedVersionNumber: z.number().int().nonnegative(),
});
export const generateSpecificationRequest = z
  .strictObject({
    docType: documentTypeSchema,
    locale: locale.default('vi'),
    documentId: z.uuid().optional(),
    expectedVersionNumber: expectedHead.shape.expectedVersionNumber.optional(),
  })
  .refine(
    (value) => (value.documentId === undefined) === (value.expectedVersionNumber === undefined),
  );
export const editSpecificationRequest = expectedHead.extend({
  blocks: specificationSection.shape.blocks,
});
export const specificationSectionKey = key;
export const specificationVersionNumber = z
  .string()
  .regex(/^[1-9][0-9]{0,9}$/)
  .transform(Number)
  .pipe(z.number().max(2147483647));
export const specificationIdempotencyKey = z.string().regex(/^[a-zA-Z0-9._:-]{1,128}$/);
export type SpecificationSource = z.infer<typeof specificationSource>;
export type SpecificationSection = z.infer<typeof specificationSection>;
export type SpecificationPayload = z.infer<typeof specificationPayload>;
export type SpecificationBlocker = z.infer<typeof specificationBlocker> & {
  questionIds?: string[];
};
export type SpecificationOutput = z.infer<typeof specificationOutput>;
