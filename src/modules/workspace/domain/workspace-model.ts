import type { z } from 'zod/v4';
import type {
  AnalysisIssue,
  ExtractedRequirement,
  SuggestedOption,
  requirementFieldsSchema,
} from './analysis-schemas';
import type {
  BriefDetails,
  projectStatuses,
  RequirementInput,
  RequirementStatus,
} from './project-planner';

export const decisionStatuses = ['Pending', 'Assumed', 'Confirmed', 'Rejected'] as const;
export type DecisionStatus = (typeof decisionStatuses)[number];
export type AnalysisStatus = 'Clear' | 'Ambiguous' | 'Blocked';

export interface RequirementDraft extends ExtractedRequirement {
  review: 'pending' | 'accepted' | 'discarded';
  requirementId: string | null;
}

export type RequirementFields = z.infer<typeof requirementFieldsSchema>;
export interface Requirement extends Omit<
  RequirementInput,
  'status' | 'decisionId' | 'expectedUpdatedAt'
> {
  id: string;
  code: string;
  status: RequirementStatus;
  decisionId: string | null;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  brief: string;
  briefDetails: BriefDetails;
  briefRevision: number;
  status: (typeof projectStatuses)[number];
  archivedAt: string | null;
  updatedAt: string;
}

export interface Suggestion extends SuggestedOption {
  id: string;
  status: 'Assumed';
  isDefault: boolean;
}

export interface ClarificationAnswer {
  id: string;
  text: string;
  status: Exclude<DecisionStatus, 'Pending'>;
  actorUserId: string | null;
  createdAt: string;
}

export interface Decision {
  id: string;
  code: string;
  topic: string;
  text: string;
  status: DecisionStatus;
  rationale: string | null;
  impact: string | null;
  isCurrent: boolean;
  questionId: string | null;
  updatedAt: string;
  history: {
    id: string;
    previousStatus: string | null;
    previousText: string | null;
    newStatus: string;
    newText: string;
    previousDetails: DecisionDetails | null;
    newDetails: DecisionDetails | null;
    changeReason: string | null;
    changedByUserId: string;
    createdAt: string;
  }[];
}

export type DecisionDetails = Pick<Decision, 'topic' | 'rationale' | 'impact'>;
export type RequirementSnapshot = Omit<Requirement, 'id' | 'code' | 'updatedAt'>;

export interface ProjectDocument {
  id: string;
  title: string;
  docType: string;
  latestVersionNumber: number;
  contextStale: boolean;
  latestVersion: { contentMd: string; reviewStatus: string; createdAt: string } | null;
}

export interface ClarificationQuestion {
  id: string;
  text: string;
  reason: string | null;
  required: boolean;
  issueCodes: string[];
  suggestions: Suggestion[];
  decisionStatus: DecisionStatus;
  latestAnswer: ClarificationAnswer | null;
}

export interface AnalysisTaskMetadata {
  taskId: string;
  templateVersion: string;
  provider: string;
  modelId: string;
}

export interface AnalysisQuestionDraft {
  text: string;
  reason: string;
  required: boolean;
  issueCodes: string[];
  options: SuggestedOption[];
  defaultOption: number | null;
}

export interface AnalysisDraft {
  requirements: RequirementDraft[];
  issues: AnalysisIssue[];
  questions: AnalysisQuestionDraft[];
  tasks: AnalysisTaskMetadata[];
}

export interface ProjectAnalysis extends Omit<AnalysisDraft, 'questions'> {
  id: string;
  questions: ClarificationQuestion[];
}

export function getAnalysisReadiness(analysis: ProjectAnalysis) {
  const issueByCode = new Map(analysis.issues.map((issue) => [issue.code, issue]));
  const blockers = analysis.questions.filter(
    (question) => question.required && question.decisionStatus !== 'Confirmed',
  );
  const resolvedIssueCodes = new Set(
    analysis.questions.flatMap((question) =>
      question.decisionStatus === 'Confirmed' ? question.issueCodes : [],
    ),
  );
  const unresolvedIssues = analysis.issues.filter((issue) => !resolvedIssueCodes.has(issue.code));
  const blockedIssues = blockers.flatMap((question) =>
    question.issueCodes.flatMap((code) => {
      const issue = issueByCode.get(code);
      return issue?.importance === 'critical' ? [issue] : [];
    }),
  );
  const globalBlock = blockedIssues.some((issue) => !issue.requirementCodes.length);
  const referencedCodes = new Set(blockedIssues.flatMap((issue) => issue.requirementCodes));
  const blockedRequirementCodes = analysis.requirements
    .filter((item) => globalBlock || referencedCodes.has(item.code))
    .map((item) => item.code);
  const assumptions = analysis.questions.flatMap((question) =>
    question.decisionStatus === 'Assumed' && question.latestAnswer
      ? [
          {
            questionId: question.id,
            question: question.text,
            text: question.latestAnswer.text,
            status: 'Assumed' as const,
          },
        ]
      : [],
  );
  const pendingDefaults = analysis.questions.flatMap((question) => {
    const suggestion = question.suggestions.find((item) => item.isDefault);
    return !question.required && question.decisionStatus === 'Pending' && suggestion
      ? [
          {
            questionId: question.id,
            question: question.text,
            text: suggestion.text,
            status: suggestion.status,
          },
        ]
      : [];
  });
  const hasUnknowns = analysis.requirements.some(
    (item) => item.review !== 'discarded' && ['assumption', 'unknown'].includes(item.category),
  );
  const status: AnalysisStatus = blockers.length
    ? 'Blocked'
    : unresolvedIssues.length || assumptions.length || hasUnknowns
      ? 'Ambiguous'
      : 'Clear';

  return {
    status,
    canContinue: !blockers.length,
    globalBlock,
    blockedRequirementCodes,
    blockingQuestionIds: blockers.map((question) => question.id),
    unresolvedIssueCodes: unresolvedIssues.map((issue) => issue.code),
    assumptions,
    pendingDefaults,
  };
}

export interface WorkspaceState {
  project: Project;
  requirements: Requirement[];
  analysis: ProjectAnalysis | null;
  readiness: ReturnType<typeof getAnalysisReadiness> | null;
}
