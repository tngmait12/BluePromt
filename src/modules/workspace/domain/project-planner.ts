import { z } from 'zod/v4';
import {
  projectBriefSchema,
  requirementCategories,
  requirementFieldsSchema,
} from './analysis-schemas';

export const projectStatuses = ['active', 'archived'] as const;
export const requirementStatuses = ['pending', 'assumed', 'confirmed', 'rejected'] as const;
export const plannerCategories = [...requirementCategories, 'business_rule'] as const;

const briefEntries = z.array(z.string().trim().min(1).max(240)).max(12);
export const briefDetailsSchema = z.strictObject({
  description: z.string().trim().max(2000),
  vision: z.string().trim().max(1200),
  targetUsers: briefEntries,
  platforms: briefEntries,
  constraints: briefEntries,
  goals: briefEntries,
});

export type BriefDetails = z.infer<typeof briefDetailsSchema>;
export const emptyBriefDetails: BriefDetails = {
  description: '',
  vision: '',
  targetUsers: [],
  platforms: [],
  constraints: [],
  goals: [],
};

export function assembleBrief(brief: string, details: BriefDetails) {
  const sections = [
    ['Mô tả / Description', details.description],
    ['Tầm nhìn / Vision', details.vision],
    ['Người dùng / Target users', details.targetUsers.join('\n')],
    ['Nền tảng / Platforms', details.platforms.join('\n')],
    ['Ràng buộc / Constraints', details.constraints.join('\n')],
    ['Mục tiêu / Goals', details.goals.join('\n')],
  ] as const;
  return [...sections.flatMap(([label, text]) => (text ? [`${label}\n${text}`] : [])), brief]
    .filter(Boolean)
    .join('\n\n');
}

export const projectInputFields = {
  name: z.string().trim().min(1).max(120),
  brief: projectBriefSchema,
  briefDetails: briefDetailsSchema,
};

export const plannerRequirementSchema = requirementFieldsSchema.extend({
  category: z.enum(plannerCategories),
  status: z.enum(requirementStatuses).optional(),
  decisionId: z.uuid().nullable().optional(),
  expectedUpdatedAt: z.iso.datetime().optional(),
});

export type ProjectCreate = { name: string; brief?: string; briefDetails?: BriefDetails };
export type ProjectUpdate = Partial<ProjectCreate> & {
  expectedRevision: number;
  expectedUpdatedAt?: string;
};
export type RequirementInput = z.infer<typeof plannerRequirementSchema>;
export type RequirementStatus = (typeof requirementStatuses)[number];
