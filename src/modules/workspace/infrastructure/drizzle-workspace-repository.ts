import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  clarificationAnswers,
  clarificationQuestions,
  decisionHistory,
  projectAnalyses,
  projectDecisions,
  projectRequirements,
  projectSuggestions,
  projects,
} from '@/infrastructure/db/schema';
import { AppError } from '@/shared/errors/app-error';
import type { AnswerRequest, ReviewRequirement } from '../domain/workspace-contract';
import { workspaceConflict, workspaceNotFound } from '../domain/workspace-contract';
import {
  getAnalysisReadiness,
  type AnalysisDraft,
  type ClarificationAnswer,
  type ClarificationQuestion,
  type Decision,
  type DecisionStatus,
  type Project,
  type ProjectAnalysis,
  type Requirement,
  type RequirementFields,
  type WorkspaceState,
} from '../domain/workspace-model';
import type { Continuation, WorkspaceRepository } from '../domain/workspace-repository';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type ProjectRow = typeof projects.$inferSelect;

const decisionCode = (questionId: string) => `CLAR-${questionId}`;

function toProject(row: ProjectRow): Project {
  const { id, name, brief, briefRevision, status, updatedAt } = row;
  return { id, name, brief, briefRevision, status, updatedAt: updatedAt.toISOString() };
}

function toRequirement(row: typeof projectRequirements.$inferSelect): Requirement {
  const { id, code, category, title, description, priority, status, updatedAt } = row;
  return {
    id,
    code,
    title,
    description,
    status,
    updatedAt: updatedAt.toISOString(),
    category: category as RequirementFields['category'],
    priority: priority as RequirementFields['priority'],
  };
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

function requireActive(project: ProjectRow) {
  if (project.status === 'archived') workspaceConflict('Dự án đã lưu trữ.');
}

async function ownedProject(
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
  const createdAt = new Date(Math.max(Date.now(), decision.updatedAt.getTime() + 1));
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
  await tx
    .update(projectDecisions)
    .set({ decisionText: answerText, status, updatedAt: createdAt })
    .where(eq(projectDecisions.id, decision.id));
  await tx.insert(decisionHistory).values({
    decisionId: decision.id,
    previousStatus: decision.status,
    newStatus: status,
    previousText: decision.decisionText,
    newText: answerText,
    changedByUserId: actorId,
    createdAt,
  });
}

export class DrizzleWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly db: Database = getDb()) {}

  async listProjects(actorId: string) {
    const rows = await this.db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(eq(projects.userId, actorId))
      .orderBy(desc(projects.updatedAt), asc(projects.id));
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }

  async createProject(actorId: string, input: { name: string; brief: string }) {
    const [row] = await this.db
      .insert(projects)
      .values({ ...input, userId: actorId })
      .returning();
    if (!row)
      throw new AppError({
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        message: 'Không thể tạo dự án.',
      });
    return toProject(row);
  }

  async updateProject(
    actorId: string,
    projectId: string,
    input: { name: string; brief: string; expectedRevision: number },
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      if (project.briefRevision !== input.expectedRevision)
        workspaceConflict('Brief đã được cập nhật. Hãy tải lại dự án.');
      const [updated] = await tx
        .update(projects)
        .set({
          name: input.name,
          brief: input.brief,
          updatedAt: new Date(),
          briefRevision: project.briefRevision + Number(project.brief !== input.brief),
        })
        .where(eq(projects.id, project.id))
        .returning();
      return toProject(updated ?? workspaceNotFound());
    });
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
        brief: project.brief,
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
          })
          .onConflictDoNothing({
            target: [projectRequirements.projectId, projectRequirements.code],
          })
          .returning({ id: projectRequirements.id });
        if (!saved) workspaceConflict('Mã yêu cầu đã tồn tại trong dự án.');
        requirementId = saved.id;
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
    input: RequirementFields,
    requirementId?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'update');
      requireActive(project);
      const [saved] = requirementId
        ? await tx
            .update(projectRequirements)
            .set({ ...input, updatedAt: new Date() })
            .where(
              and(
                eq(projectRequirements.projectId, projectId),
                eq(projectRequirements.id, requirementId),
              ),
            )
            .returning()
        : await tx
            .insert(projectRequirements)
            .values({ ...input, projectId, code: `REQ-${randomUUID()}` })
            .returning();
      return toRequirement(saved ?? workspaceNotFound());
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

  async listDecisions(actorId: string, projectId: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actorId, projectId, 'share');
      const rows = await tx
        .select({ decision: projectDecisions, analysisId: clarificationQuestions.analysisId })
        .from(projectDecisions)
        .leftJoin(
          clarificationQuestions,
          eq(projectDecisions.questionId, clarificationQuestions.id),
        )
        .where(eq(projectDecisions.projectId, project.id))
        .orderBy(desc(projectDecisions.updatedAt));
      const currentId = (await currentAnalysis(tx, project))?.id;
      const history = rows.length
        ? await tx
            .select()
            .from(decisionHistory)
            .where(
              inArray(
                decisionHistory.decisionId,
                rows.map(({ decision }) => decision.id),
              ),
            )
            .orderBy(desc(decisionHistory.createdAt))
        : [];
      const byDecision = new Map<string, Decision['history']>();
      for (const entry of history) {
        const { id, previousStatus, newStatus, newText, changedByUserId, createdAt } = entry;
        const events = byDecision.get(entry.decisionId) ?? [];
        events.push({
          id,
          previousStatus,
          newStatus,
          newText,
          changedByUserId,
          createdAt: createdAt.toISOString(),
        });
        byDecision.set(entry.decisionId, events);
      }
      return {
        project: toProject(project),
        decisions: rows.map(({ decision, analysisId }): Decision => ({
          id: decision.id,
          topic: decision.topic,
          text: decision.decisionText,
          status: decision.status as DecisionStatus,
          rationale: decision.rationale,
          impact: decision.impact,
          history: byDecision.get(decision.id) ?? [],
          isCurrent: analysisId === null || analysisId === currentId,
        })),
      };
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
          brief: project.brief,
          requirements: state.requirements.filter((item) => item.category !== 'assumption'),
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
            item.category === 'assumption'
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
