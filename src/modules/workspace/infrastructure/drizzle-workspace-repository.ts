import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, notExists } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  clarificationAnswers,
  clarificationQuestions,
  contextItems,
  decisionHistory,
  documentVersions,
  projectAnalyses,
  projectDecisions,
  projectDocuments,
  projectRequirementHistory,
  projectRequirements,
  projectSuggestions,
  projects,
} from '@/infrastructure/db/schema';
import { AppError } from '@/shared/errors/app-error';
import type {
  AnswerRequest,
  DecisionCreate,
  DecisionUpdate,
  ReviewRequirement,
} from '../domain/workspace-contract';
import { workspaceConflict, workspaceNotFound } from '../domain/workspace-contract';
import {
  assembleBrief,
  emptyBriefDetails,
  type ProjectCreate,
  type ProjectUpdate,
  type RequirementInput,
} from '../domain/project-planner';
import {
  getAnalysisReadiness,
  type AnalysisDraft,
  type ClarificationAnswer,
  type ClarificationQuestion,
  type Decision,
  type DecisionStatus,
  type DecisionDetails,
  type Project,
  type ProjectAnalysis,
  type ProjectDocument,
  type Requirement,
  type RequirementSnapshot,
  type WorkspaceState,
} from '../domain/workspace-model';
import type {
  Continuation,
  ProjectContext,
  RequirementRecord,
  WorkspaceRepository,
} from '../domain/workspace-repository';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type ProjectRow = typeof projects.$inferSelect;

const decisionCode = (questionId: string) => `CLAR-${questionId}`;

function toProject(row: ProjectRow): Project {
  const { id, name, brief, briefDetails, briefRevision, status, updatedAt, archivedAt } = row;
  return {
    id,
    name,
    brief,
    briefDetails,
    briefRevision,
    status: status as Project['status'],
    updatedAt: updatedAt.toISOString(),
    archivedAt: archivedAt?.toISOString() ?? null,
  };
}

function toRequirement(row: typeof projectRequirements.$inferSelect): Requirement {
  const { id, code, updatedAt } = row;
  return { id, code, ...requirementSnapshot(row), updatedAt: updatedAt.toISOString() };
}

function requirementSnapshot(row: typeof projectRequirements.$inferSelect): RequirementSnapshot {
  const { category, title, description, priority, status, decisionId } = row;
  return {
    title,
    description,
    status: status as Requirement['status'],
    category: category as Requirement['category'],
    priority: priority as Requirement['priority'],
    decisionId,
  };
}

function nextTimestamp(previous: Date) {
  return new Date(Math.max(Date.now(), previous.getTime() + 1));
}

function checkModification(expected: string | undefined, current: Date) {
  if (expected !== undefined && expected !== current.toISOString()) {
    workspaceConflict('Dữ liệu đã thay đổi. Hãy tải lại trước khi lưu.');
  }
}

async function markDocumentsStale(tx: Transaction, projectId: string) {
  await tx
    .update(projectDocuments)
    .set({ contextStale: true })
    .where(
      and(
        eq(projectDocuments.projectId, projectId),
        eq(projectDocuments.contextStale, false),
        notExists(
          tx
            .select({ id: documentVersions.id })
            .from(documentVersions)
            .where(
              and(
                eq(documentVersions.documentId, projectDocuments.id),
                eq(documentVersions.versionNumber, projectDocuments.latestVersionNumber),
                eq(documentVersions.reviewStatus, 'approved'),
              ),
            ),
        ),
      ),
    );
}

type DecisionRow = typeof projectDecisions.$inferSelect;
type DecisionEvent = typeof decisionHistory.$inferSelect;

function decisionDetails(row: DecisionRow): DecisionDetails {
  return { topic: row.topic, rationale: row.rationale, impact: row.impact };
}

function validateDecision(status: DecisionStatus, text: string) {
  if (status === 'Confirmed' && !text) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      message: 'Nhập nội dung quyết định trước khi xác nhận.',
    });
  }
}

function toDecisionHistory(row: DecisionEvent): Decision['history'][number] {
  const {
    id,
    previousStatus,
    newStatus,
    previousText,
    newText,
    previousDetails,
    newDetails,
    changedByUserId,
    changeReason,
    createdAt,
  } = row;
  return {
    id,
    previousStatus,
    newStatus,
    previousText,
    newText,
    previousDetails,
    newDetails,
    changedByUserId,
    changeReason,
    createdAt: createdAt.toISOString(),
  };
}

function toDecision(row: DecisionRow, history: Decision['history'], isCurrent = true): Decision {
  return {
    id: row.id,
    code: row.code,
    questionId: row.questionId,
    ...decisionDetails(row),
    text: row.decisionText,
    status: row.status as DecisionStatus,
    updatedAt: row.updatedAt.toISOString(),
    history,
    isCurrent,
  };
}

async function appendDecisionHistory(
  tx: Transaction,
  actorId: string,
  previous: DecisionRow | null,
  current: DecisionRow,
  changeReason?: string,
) {
  await tx.insert(decisionHistory).values({
    decisionId: current.id,
    changedByUserId: actorId,
    changeReason: changeReason || null,
    previousStatus: previous?.status ?? null,
    newStatus: current.status,
    previousText: previous?.decisionText ?? null,
    newText: current.decisionText,
    previousDetails: previous ? decisionDetails(previous) : null,
    newDetails: decisionDetails(current),
    createdAt: current.updatedAt,
  });
}

function readDecisionHistory(tx: Transaction, ids: string[]) {
  return tx
    .select()
    .from(decisionHistory)
    .where(inArray(decisionHistory.decisionId, ids))
    .orderBy(desc(decisionHistory.createdAt), desc(decisionHistory.id));
}

function readDecisions(tx: Transaction, projectId: string) {
  return tx
    .select({ decision: projectDecisions, analysisId: clarificationQuestions.analysisId })
    .from(projectDecisions)
    .leftJoin(
      clarificationQuestions,
      and(
        eq(projectDecisions.questionId, clarificationQuestions.id),
        eq(clarificationQuestions.projectId, projectId),
      ),
    )
    .where(eq(projectDecisions.projectId, projectId))
    .orderBy(desc(projectDecisions.updatedAt), asc(projectDecisions.id));
}

async function readDocuments(
  tx: Transaction,
  projectId: string,
  documentId?: string,
): Promise<ProjectDocument[]> {
  const rows = await tx
    .select({
      document: projectDocuments,
      version: {
        contentMd: documentVersions.contentMd,
        reviewStatus: documentVersions.reviewStatus,
        createdAt: documentVersions.createdAt,
      },
    })
    .from(projectDocuments)
    .leftJoin(
      documentVersions,
      and(
        eq(documentVersions.documentId, projectDocuments.id),
        eq(documentVersions.versionNumber, projectDocuments.latestVersionNumber),
      ),
    )
    .where(
      and(
        eq(projectDocuments.projectId, projectId),
        documentId ? eq(projectDocuments.id, documentId) : undefined,
      ),
    )
    .orderBy(desc(projectDocuments.updatedAt), asc(projectDocuments.id));
  return rows.map(({ document, version }) => {
    const { id, title, docType, latestVersionNumber, contextStale } = document;
    return {
      id,
      title,
      docType,
      latestVersionNumber,
      contextStale,
      latestVersion: version ? { ...version, createdAt: version.createdAt.toISOString() } : null,
    };
  });
}

function toAnswer(answer: typeof clarificationAnswers.$inferSelect): ClarificationAnswer {
  return {
    id: answer.id,
    text: answer.answerText,
    status: answer.resolutionStatus as ClarificationAnswer['status'],
    actorUserId: answer.actorUserId,
    createdAt: answer.createdAt.toISOString(),
  };
}

export function requireActive(project: ProjectRow) {
  if (project.status === 'archived') workspaceConflict('Dự án đã lưu trữ.');
}

export async function ownedProject(
  tx: Transaction,
  actorId: string,
  projectId: string,
  lock: 'share' | 'update',
) {
  const [project] = await tx
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, actorId)))
    .for(lock);
  return project ?? workspaceNotFound();
}

async function currentAnalysis(tx: Transaction, project: ProjectRow) {
  const [analysis] = await tx
    .select()
    .from(projectAnalyses)
    .where(
      and(
        eq(projectAnalyses.projectId, project.id),
        eq(projectAnalyses.briefRevision, project.briefRevision),
      ),
    );
  return analysis;
}

async function loadQuestions(
  tx: Transaction,
  projectId: string,
  analysisId: string,
): Promise<ClarificationQuestion[]> {
  const questions = await tx
    .select()
    .from(clarificationQuestions)
    .where(
      and(
        eq(clarificationQuestions.projectId, projectId),
        eq(clarificationQuestions.analysisId, analysisId),
      ),
    )
    .orderBy(asc(clarificationQuestions.position));
  if (!questions.length) return [];
  const ids = questions.map((question) => question.id);
  const suggestions = await tx
    .select()
    .from(projectSuggestions)
    .where(
      and(eq(projectSuggestions.projectId, projectId), inArray(projectSuggestions.questionId, ids)),
    )
    .orderBy(asc(projectSuggestions.position));
  const answers = await tx
    .selectDistinctOn([clarificationAnswers.questionId])
    .from(clarificationAnswers)
    .where(inArray(clarificationAnswers.questionId, ids))
    .orderBy(
      clarificationAnswers.questionId,
      desc(clarificationAnswers.createdAt),
      desc(clarificationAnswers.id),
    );
  const answerByQuestion = new Map(answers.map((answer) => [answer.questionId, toAnswer(answer)]));
  return questions.map((question) => {
    const latestAnswer = answerByQuestion.get(question.id) ?? null;
    return {
      id: question.id,
      text: question.questionText,
      reason: question.reason,
      required: question.required,
      issueCodes: question.issueCodes,
      decisionStatus: latestAnswer?.status ?? 'Pending',
      latestAnswer,
      suggestions: suggestions
        .filter((item) => item.questionId === question.id)
        .map((item) => ({
          id: item.id,
          text: item.content,
          pros: item.pros ?? '',
          cons: item.cons ?? '',
          status: 'Assumed',
          isDefault: item.isDefault,
        })),
    };
  });
}

async function loadWorkspace(tx: Transaction, project: ProjectRow): Promise<WorkspaceState> {
  const saved = await tx
    .select()
    .from(projectRequirements)
    .where(eq(projectRequirements.projectId, project.id))
    .orderBy(asc(projectRequirements.createdAt), asc(projectRequirements.id));
  const row = await currentAnalysis(tx, project);
  const analysis: ProjectAnalysis | null = row
    ? {
        id: row.id,
        requirements: row.requirements,
        issues: row.issues,
        tasks: row.tasks,
        questions: await loadQuestions(tx, project.id, row.id),
      }
    : null;
  return {
    project: toProject(project),
    requirements: saved.map(toRequirement),
    analysis,
    readiness: analysis ? getAnalysisReadiness(analysis) : null,
  };
}

async function recordAnswer(
  tx: Transaction,
  project: ProjectRow,
  actorId: string,
  question: ClarificationQuestion,
  status: ClarificationAnswer['status'],
  answerText: string,
) {
  const [decision] = await tx
    .select()
    .from(projectDecisions)
    .where(
      and(eq(projectDecisions.projectId, project.id), eq(projectDecisions.questionId, question.id)),
    );
  if (!decision) workspaceConflict('Câu hỏi hiện không có quyết định để cập nhật.');
  const createdAt = nextTimestamp(decision.updatedAt);
  await tx.insert(clarificationAnswers).values({
    questionId: question.id,
    answerText,
    resolutionStatus: status,
    actorUserId: actorId,
    createdAt,
  });
  await tx
    .update(clarificationQuestions)
    .set({ status: status === 'Rejected' ? 'dismissed' : 'answered' })
    .where(eq(clarificationQuestions.id, question.id));
  const [updated] = await tx
    .update(projectDecisions)
    .set({ decisionText: answerText, status, updatedAt: createdAt })
    .where(eq(projectDecisions.id, decision.id))
    .returning();
  await appendDecisionHistory(tx, actorId, decision, updated ?? workspaceNotFound());
  await markDocumentsStale(tx, project.id);
}

export async function readProjectContext(tx: Transaction, project: ProjectRow) {
  const state = await loadWorkspace(tx, project);
  const requirements: ProjectContext['requirements'] = {
    pending: [],
    assumed: [],
    confirmed: [],
    rejected: [],
  };
  for (const requirement of state.requirements) requirements[requirement.status].push(requirement);
  const decisions: ProjectContext['decisions'] = {
    Pending: [],
    Assumed: [],
    Confirmed: [],
    Rejected: [],
  };
  const decisionVersions = new Map<string, string>();
  for (const { decision, analysisId } of await readDecisions(tx, project.id)) {
    if (analysisId !== null && analysisId !== state.analysis?.id) continue;
    decisionVersions.set(decision.id, decision.updatedAt.toISOString());
    const status = decision.status as DecisionStatus;
    decisions[status].push({
      id: decision.id,
      code: decision.code,
      ...decisionDetails(decision),
      text: decision.decisionText,
      status,
    });
  }
  const notes = await tx
    .select({
      id: contextItems.id,
      itemType: contextItems.itemType,
      title: contextItems.title,
      content: contextItems.content,
    })
    .from(contextItems)
    .where(and(eq(contextItems.projectId, project.id), eq(contextItems.isActive, true)))
    .orderBy(asc(contextItems.createdAt), asc(contextItems.id));
  return {
    context: {
      project: state.project,
      sourceBrief: assembleBrief(project.brief, project.briefDetails),
      readiness: state.readiness,
      requirements,
      decisions,
      notes,
    } satisfies ProjectContext,
    decisionVersions,
    candidates: state.analysis?.requirements ?? [],
  };
}

export class DrizzleWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly db: Database = getDb()) {}

  async listProjects(actorId: string, status?: Project['status']) {
    const rows = await this.db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        archivedAt: projects.archivedAt,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(and(eq(projects.userId, actorId), status ? eq(projects.status, status) : undefined))
      .orderBy(desc(projects.updatedAt), asc(projects.id));
    return rows.map((row) => ({
      ...row,
      status: row.status as Project['status'],
      updatedAt: row.updatedAt.toISOString(),
      archivedAt: row.archivedAt?.toISOString() ?? null,
    }));
  }

  async createProject(actorId: string, input: ProjectCreate) {
    const [row] = await this.db
      .insert(projects)
      .values({
        name: input.name,
        brief: input.brief ?? '',
        briefDetails: input.briefDetails ?? emptyBriefDetails,
        userId: actorId,
      })
      .returning();
    if (!row)
      throw new AppError({
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        message: 'Không thể tạo dự án.',
      });
    return toProject(row);
  }

  async updateProject(actorId: string, projectId: string, input: ProjectUpdate) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      if (project.briefRevision !== input.expectedRevision)
        workspaceConflict('Brief đã được cập nhật. Hãy tải lại dự án.');
      checkModification(input.expectedUpdatedAt, project.updatedAt);
      const name = input.name ?? project.name;
      const brief = input.brief ?? project.brief;
      const briefDetails = input.briefDetails ?? project.briefDetails;
      const briefChanged =
        brief !== project.brief ||
        (Object.keys(emptyBriefDetails) as (keyof typeof emptyBriefDetails)[]).some(
          (field) =>
            JSON.stringify(briefDetails[field]) !== JSON.stringify(project.briefDetails[field]),
        );
      if (!briefChanged && name === project.name) return toProject(project);
      const [updated] = await tx
        .update(projects)
        .set({
          name,
          brief,
          briefDetails,
          updatedAt: nextTimestamp(project.updatedAt),
          briefRevision: project.briefRevision + Number(briefChanged),
        })
        .where(eq(projects.id, project.id))
        .returning();
      await markDocumentsStale(tx, project.id);
      return toProject(updated ?? workspaceNotFound());
    });
  }

  async archiveProject(actorId: string, projectId: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      if (project.status === 'archived') return toProject(project);
      const archivedAt = nextTimestamp(project.updatedAt);
      const [archived] = await tx
        .update(projects)
        .set({ status: 'archived', archivedAt, updatedAt: archivedAt })
        .where(eq(projects.id, project.id))
        .returning();
      return toProject(archived ?? workspaceNotFound());
    });
  }

  async getProject(actorId: string, projectId: string) {
    const [project] = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, actorId)));
    return toProject(project ?? workspaceNotFound());
  }

  async getWorkspace(actorId: string, projectId: string) {
    return this.db.transaction(async (tx) =>
      loadWorkspace(tx, await ownedProject(tx, actorId, projectId, 'share')),
    );
  }

  async saveAnalysis(actorId: string, projectId: string, revision: number, draft: AnalysisDraft) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      if (revision !== project.briefRevision)
        workspaceConflict('Brief đã thay đổi trong lúc phân tích. Hãy phân tích bản mới.');
      if (await currentAnalysis(tx, project)) return loadWorkspace(tx, project);
      const analysisId = randomUUID();
      await tx.insert(projectAnalyses).values({
        id: analysisId,
        projectId,
        briefRevision: revision,
        brief: assembleBrief(project.brief, project.briefDetails),
        requirements: draft.requirements,
        issues: draft.issues,
        tasks: draft.tasks,
      });

      for (const [position, question] of draft.questions.entries()) {
        const questionId = randomUUID();
        await tx.insert(clarificationQuestions).values({
          id: questionId,
          projectId,
          analysisId,
          position,
          questionText: question.text,
          reason: question.reason,
          issueCodes: question.issueCodes,
          required: question.required,
        });
        await tx.insert(projectSuggestions).values(
          question.options.map((option, index) => ({
            projectId,
            questionId,
            category: 'clarification_option',
            status: 'Assumed',
            content: option.text,
            pros: option.pros,
            cons: option.cons,
            isDefault: index === question.defaultOption,
            position: index,
          })),
        );
        const decisionId = randomUUID();
        await tx.insert(projectDecisions).values({
          id: decisionId,
          projectId,
          questionId,
          code: decisionCode(questionId),
          topic: question.text,
          decisionText: '',
          status: 'Pending',
          rationale: question.reason,
          impact: [
            ...new Set(
              draft.issues
                .filter((issue) => question.issueCodes.includes(issue.code))
                .map((issue) => issue.impact),
            ),
          ].join(', '),
        });
        await tx.insert(decisionHistory).values({
          decisionId,
          newStatus: 'Pending',
          newText: '',
          changedByUserId: actorId,
          changeReason: 'requirement_analysis_requested',
        });
      }
      if (draft.questions.length) await markDocumentsStale(tx, project.id);
      return loadWorkspace(tx, project);
    });
  }

  async reviewRequirement(
    actorId: string,
    projectId: string,
    analysisId: string,
    code: string,
    input: ReviewRequirement,
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const analysis = await currentAnalysis(tx, project);
      if (analysis?.id !== analysisId)
        workspaceConflict('Hãy duyệt yêu cầu của bản phân tích hiện tại.');
      const draft = analysis.requirements.find((item) => item.code === code) ?? workspaceNotFound();
      if (draft.review !== 'pending') {
        const saved = draft.requirementId
          ? await tx
              .select()
              .from(projectRequirements)
              .where(
                and(
                  eq(projectRequirements.id, draft.requirementId),
                  eq(projectRequirements.projectId, projectId),
                ),
              )
              .then((rows) => rows[0])
          : null;
        if (
          (draft.review === 'discarded' && input.action === 'discard') ||
          (saved &&
            input.action === 'accept' &&
            saved.title === input.requirement.title &&
            saved.description === input.requirement.description &&
            saved.category === input.requirement.category &&
            saved.priority === input.requirement.priority)
        )
          return loadWorkspace(tx, project);
        workspaceConflict('Đề xuất này đã được duyệt. Hãy tải lại danh sách.');
      }
      let requirementId: string | null = null;
      if (input.action === 'accept') {
        const [saved] = await tx
          .insert(projectRequirements)
          .values({
            ...input.requirement,
            projectId,
            code: `R${project.briefRevision}-${code}`,
            status: input.requirement.category === 'assumption' ? 'assumed' : 'pending',
          })
          .onConflictDoNothing({
            target: [projectRequirements.projectId, projectRequirements.code],
          })
          .returning();
        if (!saved) workspaceConflict('Mã yêu cầu đã tồn tại trong dự án.');
        requirementId = saved.id;
        await tx.insert(projectRequirementHistory).values({
          requirementId,
          current: requirementSnapshot(saved),
          changedByUserId: actorId,
        });
        await markDocumentsStale(tx, project.id);
      }
      await tx
        .update(projectAnalyses)
        .set({
          requirements: analysis.requirements.map((item) =>
            item.code === code
              ? {
                  ...item,
                  requirementId,
                  review: input.action === 'accept' ? 'accepted' : 'discarded',
                }
              : item,
          ),
        })
        .where(eq(projectAnalyses.id, analysis.id));
      return loadWorkspace(tx, project);
    });
  }

  async saveRequirement(
    actorId: string,
    projectId: string,
    input: RequirementInput,
    requirementId?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const previous = requirementId
        ? await this.requirementRow(tx, project.id, requirementId)
        : null;
      if (previous) checkModification(input.expectedUpdatedAt, previous.updatedAt);
      const decisionId =
        input.decisionId === undefined ? (previous?.decisionId ?? null) : input.decisionId;
      if (decisionId) {
        const [linked] = await tx
          .select({ id: projectDecisions.id })
          .from(projectDecisions)
          .where(
            and(eq(projectDecisions.projectId, project.id), eq(projectDecisions.id, decisionId)),
          );
        if (!linked) workspaceNotFound();
      }
      const fields = {
        title: input.title,
        description: input.description,
        category: input.category,
        priority: input.priority,
        decisionId,
      };
      const changed =
        previous &&
        (Object.keys(fields) as (keyof typeof fields)[]).some(
          (key) => previous[key] !== fields[key],
        );
      const priorStatus = previous?.status as Requirement['status'] | undefined;
      const status =
        input.status ??
        (priorStatus === 'confirmed' && changed ? 'pending' : priorStatus) ??
        'pending';
      if (previous && !changed && status === priorStatus) return toRequirement(previous);
      const values = {
        ...fields,
        status,
        updatedAt: previous ? nextTimestamp(previous.updatedAt) : new Date(),
      };
      const [saved] = previous
        ? await tx
            .update(projectRequirements)
            .set(values)
            .where(
              and(
                eq(projectRequirements.projectId, project.id),
                eq(projectRequirements.id, previous.id),
              ),
            )
            .returning()
        : await tx
            .insert(projectRequirements)
            .values({ ...values, projectId, code: `REQ-${randomUUID()}` })
            .returning();
      if (!saved) workspaceNotFound();
      await tx.insert(projectRequirementHistory).values({
        requirementId: saved.id,
        changedByUserId: actorId,
        previous: previous ? requirementSnapshot(previous) : null,
        current: requirementSnapshot(saved),
        createdAt: saved.updatedAt,
      });
      await markDocumentsStale(tx, project.id);
      return toRequirement(saved);
    });
  }

  private async requirementRow(tx: Transaction, projectId: string, requirementId: string) {
    const [row] = await tx
      .select()
      .from(projectRequirements)
      .where(
        and(
          eq(projectRequirements.projectId, projectId),
          eq(projectRequirements.id, requirementId),
        ),
      );
    return row ?? workspaceNotFound();
  }

  async getRequirement(
    actorId: string,
    projectId: string,
    requirementId: string,
  ): Promise<RequirementRecord> {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'share');
      const requirement = await this.requirementRow(tx, project.id, requirementId);
      const history = await tx
        .select()
        .from(projectRequirementHistory)
        .where(eq(projectRequirementHistory.requirementId, requirement.id))
        .orderBy(desc(projectRequirementHistory.createdAt), desc(projectRequirementHistory.id));
      return {
        requirement: toRequirement(requirement),
        history: history.map(({ id, previous, current, changedByUserId, createdAt }) => ({
          id,
          previous,
          current,
          changedByUserId,
          createdAt: createdAt.toISOString(),
        })),
      };
    });
  }

  async answer(actorId: string, projectId: string, questionId: string, input: AnswerRequest) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const analysis = await currentAnalysis(tx, project);
      if (!analysis) workspaceNotFound();
      const questions = await loadQuestions(tx, projectId, analysis.id);
      const question = questions.find((item) => item.id === questionId) ?? workspaceNotFound();
      if (question.required && input.resolutionStatus === 'Assumed') {
        workspaceConflict('Câu hỏi bắt buộc cần câu trả lời được xác nhận.');
      }
      const suggestion = input.suggestionId
        ? (question.suggestions.find((item) => item.id === input.suggestionId) ??
          workspaceNotFound())
        : question.suggestions.find((item) => item.isDefault);
      const text =
        input.answerText ||
        (input.suggestionId || input.resolutionStatus === 'Assumed'
          ? suggestion?.text
          : undefined) ||
        '';
      if (
        question.latestAnswer?.status === input.resolutionStatus &&
        question.latestAnswer.text === text
      ) {
        return loadWorkspace(tx, project);
      }
      if (input.expectedAnswerId !== (question.latestAnswer?.id ?? null)) {
        workspaceConflict('Câu trả lời đã thay đổi. Hãy tải lại trước khi lưu.');
      }
      await recordAnswer(tx, project, actorId, question, input.resolutionStatus, text);
      return loadWorkspace(tx, project);
    });
  }

  async createDecision(actorId: string, projectId: string, input: DecisionCreate) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const { changeReason, ...fields } = input;
      validateDecision(fields.status, fields.decisionText);
      const [created] = await tx
        .insert(projectDecisions)
        .values({
          ...fields,
          code: `DEC-${randomUUID()}`,
          projectId: project.id,
        })
        .returning();
      if (!created) workspaceNotFound();
      await appendDecisionHistory(tx, actorId, null, created, changeReason);
      await markDocumentsStale(tx, project.id);
      return toDecision(
        created,
        (await readDecisionHistory(tx, [created.id])).map(toDecisionHistory),
      );
    });
  }

  async updateDecision(
    actorId: string,
    projectId: string,
    decisionId: string,
    input: DecisionUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const [previous] = await tx
        .select()
        .from(projectDecisions)
        .where(
          and(eq(projectDecisions.projectId, project.id), eq(projectDecisions.id, decisionId)),
        );
      if (!previous) workspaceNotFound();
      if (previous.questionId) workspaceConflict('Cập nhật quyết định này qua câu hỏi làm rõ.');
      checkModification(input.expectedUpdatedAt, previous.updatedAt);
      const topic = input.topic ?? previous.topic;
      const decisionText = input.decisionText ?? previous.decisionText;
      const changedScope = topic !== previous.topic || decisionText !== previous.decisionText;
      const priorStatus = previous.status as DecisionStatus;
      const status =
        input.status ?? (priorStatus === 'Confirmed' && changedScope ? 'Pending' : priorStatus);
      const fields = {
        topic,
        decisionText,
        status,
        rationale: input.rationale === undefined ? previous.rationale : input.rationale,
        impact: input.impact === undefined ? previous.impact : input.impact,
      };
      validateDecision(status, decisionText);
      let current = previous;
      if (
        (Object.keys(fields) as (keyof typeof fields)[]).some(
          (key) => fields[key] !== previous[key],
        )
      ) {
        const [updated] = await tx
          .update(projectDecisions)
          .set({ ...fields, updatedAt: nextTimestamp(previous.updatedAt) })
          .where(
            and(eq(projectDecisions.projectId, project.id), eq(projectDecisions.id, decisionId)),
          )
          .returning();
        current = updated ?? workspaceNotFound();
        await appendDecisionHistory(tx, actorId, previous, current, input.changeReason);
        await markDocumentsStale(tx, project.id);
      }
      return toDecision(
        current,
        (await readDecisionHistory(tx, [decisionId])).map(toDecisionHistory),
      );
    });
  }

  async listDecisions(actorId: string, projectId: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'share');
      const rows = await readDecisions(tx, project.id);
      const currentId = (await currentAnalysis(tx, project))?.id;
      const history = rows.length
        ? await readDecisionHistory(
            tx,
            rows.map(({ decision }) => decision.id),
          )
        : [];
      const byDecision = new Map<string, Decision['history']>();
      for (const entry of history) {
        const events = byDecision.get(entry.decisionId) ?? [];
        events.push(toDecisionHistory(entry));
        byDecision.set(entry.decisionId, events);
      }
      return {
        project: toProject(project),
        decisions: rows.map(({ decision, analysisId }) =>
          toDecision(
            decision,
            byDecision.get(decision.id) ?? [],
            analysisId === null || analysisId === currentId,
          ),
        ),
      };
    });
  }

  async getProjectContext(actorId: string, projectId: string): Promise<ProjectContext> {
    return this.db.transaction(async (tx) => {
      const { context } = await readProjectContext(
        tx,
        await ownedProject(tx, actorId, projectId, 'share'),
      );
      return context;
    });
  }

  async listDocuments(actorId: string, projectId: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'share');
      return { project: toProject(project), documents: await readDocuments(tx, project.id) };
    });
  }

  async getDocument(actorId: string, projectId: string, documentId: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'share');
      const [document] = await readDocuments(tx, project.id, documentId);
      return { project: toProject(project), document: document ?? workspaceNotFound() };
    });
  }

  async continueAnalysis(
    actorId: string,
    projectId: string,
    analysisId: string,
    useDefaults: boolean,
  ): Promise<Continuation> {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const state = await loadWorkspace(tx, project);
      if (state.analysis?.id !== analysisId || !state.readiness)
        workspaceConflict('Hãy phân tích brief hiện tại trước khi tiếp tục.');
      if (!state.readiness.canContinue) {
        throw new AppError({
          code: 'PREREQUISITE_NOT_MET',
          statusCode: 409,
          message: 'Hãy xác nhận các câu hỏi bắt buộc trước khi tiếp tục.',
          details: state.readiness.blockingQuestionIds.map((id) => ({
            field: id,
            issue: 'Confirmed answer required',
          })),
        });
      }
      let analysis = state.analysis;
      if (useDefaults && state.readiness.pendingDefaults.length) {
        const pending = new Map(
          state.readiness.pendingDefaults.map((item) => [item.questionId, item.text]),
        );
        for (const question of analysis.questions) {
          const text = pending.get(question.id);
          if (text) await recordAnswer(tx, project, actorId, question, 'Assumed', text);
        }
        analysis = { ...analysis, questions: await loadQuestions(tx, projectId, analysisId) };
      }
      const readiness = getAnalysisReadiness(analysis);
      return {
        analysisId,
        readiness,
        context: {
          brief: assembleBrief(project.brief, project.briefDetails),
          requirements: state.requirements.filter(
            (item) => item.status === 'confirmed' || item.status === 'pending',
          ),
          confirmed: analysis.questions.flatMap((question) =>
            question.latestAnswer?.status === 'Confirmed'
              ? [
                  {
                    questionId: question.id,
                    question: question.text,
                    issueCodes: question.issueCodes,
                    answer: question.latestAnswer,
                  },
                ]
              : [],
          ),
          assumedRequirements: state.requirements.flatMap((item) =>
            item.status === 'assumed'
              ? [{ code: item.code, text: item.description, status: 'Assumed' as const }]
              : [],
          ),
          issues: analysis.issues,
          openIssues: analysis.issues.filter((issue) =>
            readiness.unresolvedIssueCodes.includes(issue.code),
          ),
        },
      };
    });
  }
}
