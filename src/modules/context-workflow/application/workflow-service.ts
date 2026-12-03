import {
  parseWorkspaceInput,
  workspaceConflict,
  workspaceNotFound,
} from '@/modules/workspace/domain/workspace-contract';
import {
  defaultContextBudget,
  generatePhasePromptSchema,
  reopenPhaseSchema,
  reviewPhaseOutputSchema,
  submitPhaseOutputSchema,
} from '../domain/phase-context-contract';
import {
  customTemplateSchema,
  editRoadmapSchema,
  generateRoadmapSchema,
  phaseMutationSchema,
  type Phase,
  type PhaseStatus,
  type Roadmap,
  type WorkflowActor,
} from '../domain/workflow-contract';
import type { WorkflowRepository, WorkflowSession } from '../domain/workflow-repository';
import { submissionArtifact } from './workflow-artifact-service';
import {
  assertApplicable,
  assertCanGeneratePhasePrompt,
  assertPhaseTransition,
  assertPhaseOutputs,
  phaseBlockers,
  prerequisitesNotMet,
  roadmapPresentation,
  validateGraph,
} from '../domain/workflow-rules';
import { selectionOptions } from './phase-context';
import {
  assertCurrentPhasePrompt,
  freezePhasePrompt,
  recordPhaseReview,
  recordPhaseSubmission,
} from './phase-artifact-service';

function current(session: WorkflowSession, revision?: number) {
  const roadmap = session.roadmap ?? workspaceNotFound();
  if (revision !== undefined && roadmap.revision !== revision)
    workspaceConflict('Roadmap đã thay đổi. Hãy tải lại trước khi lưu.');
  return roadmap;
}
export function workflowView(session: WorkflowSession) {
  const presentation = session.roadmap
    ? roadmapPresentation(session.roadmap, session.sources)
    : null;
  if (session.project.status === 'archived' && presentation)
    for (const phase of presentation.phases) phase.canGeneratePrompt = false;
  return {
    project: session.project,
    roadmap: session.roadmap,
    templates: session.templates,
    events: session.events,
    presentation,
  };
}
export type WorkflowView = ReturnType<typeof workflowView>;

function getPhase(roadmap: Roadmap, phaseId: string) {
  return roadmap.phases.find((p) => p.id === phaseId) ?? workspaceNotFound();
}

function savePhase(
  session: WorkflowSession,
  roadmap: Roadmap,
  phase: Phase,
  status: PhaseStatus,
  action: string,
  note: string,
) {
  const fromStatus = phase.status;
  phase.status = status;
  return session.saveRoadmap(
    { ...roadmap, revision: roadmap.revision + 1 },
    { action, phaseKey: phase.key, fromStatus, toStatus: status, note },
  );
}

export class WorkflowService {
  constructor(private readonly repository: WorkflowRepository) {}

  read(actor: WorkflowActor) {
    return this.repository.withProject(actor, false, async (session) => workflowView(session));
  }

  createTemplate(actor: WorkflowActor, raw: unknown) {
    const definition = parseWorkspaceInput(customTemplateSchema, raw);
    validateGraph(definition);
    return this.repository.withProject(actor, true, async (session) => {
      if (
        session.templates.some(
          (t) =>
            t.definition.scope === 'project' &&
            t.definition.key === definition.key &&
            t.definition.version === definition.version,
        )
      )
        workspaceConflict('Template và version đã tồn tại. Hãy tăng version để tạo bản mới.');
      await session.createTemplate(definition);
      return workflowView(session);
    });
  }

  generate(actor: WorkflowActor, raw: unknown) {
    const input = parseWorkspaceInput(generateRoadmapSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      if (session.roadmap)
        workspaceConflict('Project đã có roadmap. Hãy chỉnh sửa roadmap hiện tại.');
      const record = session.templates.find((t) =>
        input.templateId ? t.id === input.templateId : t.definition.scope === 'system',
      );
      if (!record) workspaceNotFound();
      assertApplicable(record.definition, input.projectType);
      const roadmap: Roadmap = {
        projectId: actor.projectId,
        projectType: input.projectType,
        templateId: record.id,
        template: record.definition,
        revision: 1,
        phases: record.definition.phases.map((p) => ({
          ...p,
          id: crypto.randomUUID(),
          status: 'Draft',
          outputs: [],
        })),
        dependencies: record.definition.dependencies,
      };
      await session.saveRoadmap(roadmap, {
        action: 'generated',
        phaseKey: null,
        fromStatus: null,
        toStatus: null,
        note: `Template ${record.definition.key}@${record.definition.version}; loại project ${input.projectType}.`,
      });
      return workflowView(session);
    });
  }

  edit(actor: WorkflowActor, raw: unknown) {
    const input = parseWorkspaceInput(editRoadmapSchema, raw);
    validateGraph(input);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      if (roadmap.phases.some((p) => !['Draft', 'Blocked'].includes(p.status)))
        workspaceConflict('Chỉ chỉnh cấu trúc khi mọi phase còn Draft hoặc Blocked.');
      if (
        roadmap.phases.some(
          (p) =>
            session.artifacts.prompts.has(p.id) && !input.phases.some((next) => next.key === p.key),
        )
      )
        workspaceConflict('Giữ lại các phase đã có snapshot để bảo toàn lịch sử.');
      const phases: Phase[] = input.phases.map((definition) => {
        const previous = roadmap.phases.find((p) => p.key === definition.key);
        return {
          ...definition,
          id: previous?.id ?? crypto.randomUUID(),
          status: 'Draft',
          outputs: [],
        };
      });
      await session.saveRoadmap(
        { ...roadmap, phases, dependencies: input.dependencies, revision: roadmap.revision + 1 },
        {
          action: 'edited',
          phaseKey: null,
          fromStatus: null,
          toStatus: null,
          note: 'Owner chỉnh phạm vi/thứ tự/dependencies; phase trở lại Draft, xóa output nháp để tránh tái dùng kết quả sai phạm vi.',
        },
      );
      return workflowView(session);
    });
  }

  mutatePhase(actor: WorkflowActor, phaseId: string, raw: unknown) {
    const input = parseWorkspaceInput(phaseMutationSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      const phase = getPhase(roadmap, phaseId);
      if (input.action === 'transition') {
        const pending = session.artifacts.outputs.get(phaseId);
        if (phase.status === 'Review' && pending && !pending.approval) {
          const decision = (
            { Approved: 'approved', Running: 'changes_requested', Failed: 'rejected' } as const
          )[input.status as 'Approved' | 'Running' | 'Failed'];
          if (!decision) workspaceConflict('Hãy hoàn tất duyệt phiên bản output đang chờ.');
          await recordPhaseReview(session, roadmap, phase, pending.id, decision, input.note);
        } else {
          assertPhaseTransition(roadmap, phase, input.status, session.sources);
          if (input.status === 'Review' || input.status === 'Approved') {
            if (session.artifacts.prompts.has(phaseId))
              workspaceConflict('Hãy gửi hoặc duyệt phiên bản output từ mục Phase Prompt.');
            // Preserve the manual Prompt 21 entry point, freezing its context before recording a review.
            const prompt = await freezePhasePrompt(
              session,
              roadmap,
              phase,
              { decisionIds: [] },
              defaultContextBudget,
            );
            const output = await recordPhaseSubmission(session, phase, prompt.id, null);
            if (input.status === 'Approved')
              await recordPhaseReview(session, roadmap, phase, output.id, 'approved', input.note);
          }
        }
      } else {
        if (phase.status !== 'Running')
          workspaceConflict('Chỉ ghi deliverables khi phase đang Running.');
        assertPhaseOutputs(phase, input.outputs);
        phase.outputs = input.outputs;
      }
      await savePhase(
        session,
        roadmap,
        phase,
        input.action === 'transition' ? input.status : phase.status,
        input.action,
        input.action === 'transition' ? input.note : 'Owner cập nhật deliverables.',
      );
      return workflowView(session);
    });
  }

  checkPromptPrerequisites(actor: WorkflowActor, phaseId: string) {
    return this.repository.withProject(actor, false, async (session) => {
      if (session.project.status === 'archived')
        workspaceConflict('Project đã lưu trữ, chỉ có thể đọc.');
      const roadmap = current(session);
      const phase = getPhase(roadmap, phaseId);
      assertCanGeneratePhasePrompt(roadmap, phase, session.sources);
      return { eligible: true, revision: roadmap.revision, phaseId: phase.id };
    });
  }

  readPhase(actor: WorkflowActor, phaseId: string) {
    return this.repository.withProject(actor, false, async (session) => {
      const roadmap = current(session);
      const phase = getPhase(roadmap, phaseId);
      const options = selectionOptions(session.context);
      const history = await session.artifacts.history(phaseId);
      return {
        revision: roadmap.revision,
        phase,
        project: session.project,
        archived: session.project.status === 'archived',
        blockers: phaseBlockers(roadmap, phase, session.sources),
        reviewReasons: session.impacts.get(phase.id) ?? [],
        options:
          session.project.status === 'archived'
            ? null
            : {
                requirements: options.requirements.map(({ id, code, title, status }) => ({
                  id,
                  code,
                  title,
                  status,
                })),
                decisions: options.decisions.map(({ id, code, topic, status }) => ({
                  id,
                  code,
                  topic,
                  status,
                })),
              },
        ...history,
        outputs: history.outputs.map(({ deliverables, ...output }) => {
          const { content, ...artifact } = submissionArtifact(actor, { ...output, deliverables });
          return { ...output, deliverables: content, artifact };
        }),
      };
    });
  }

  generatePhasePrompt(actor: WorkflowActor, phaseId: string, raw: unknown) {
    const input = parseWorkspaceInput(generatePhasePromptSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      const phase = getPhase(roadmap, phaseId);
      assertCanGeneratePhasePrompt(roadmap, phase, session.sources);
      const generated = await freezePhasePrompt(
        session,
        roadmap,
        phase,
        input.selection,
        input.budget,
      );
      await savePhase(
        session,
        roadmap,
        phase,
        phase.status,
        'phase_prompt_generated',
        `Phase prompt v${generated.version}.`,
      );
      return { ...generated, revision: session.roadmap!.revision };
    });
  }

  submitPhaseOutput(actor: WorkflowActor, phaseId: string, raw: unknown) {
    const input = parseWorkspaceInput(submitPhaseOutputSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      const phase = getPhase(roadmap, phaseId);
      if (input.outputs) {
        assertPhaseOutputs(phase, input.outputs);
        phase.outputs = input.outputs;
      }
      assertPhaseTransition(roadmap, phase, 'Review', session.sources);
      const prompt = assertCurrentPhasePrompt(session, roadmap, phase, input.phasePromptId);
      if (input.executionId)
        await session.artifacts.assertExecutionOutput(input.executionId, prompt.promptVersionId);
      const output = await recordPhaseSubmission(
        session,
        phase,
        prompt.id,
        input.executionId ?? null,
      );
      await savePhase(session, roadmap, phase, 'Review', 'phase_output_submitted', input.note);
      return output;
    });
  }

  reviewPhaseOutput(actor: WorkflowActor, phaseId: string, raw: unknown) {
    const input = parseWorkspaceInput(reviewPhaseOutputSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      const phase = getPhase(roadmap, phaseId);
      const status = await recordPhaseReview(
        session,
        roadmap,
        phase,
        input.outputId,
        input.decision,
        input.note,
      );
      await savePhase(session, roadmap, phase, status, `phase_${input.decision}`, input.note);
      return session.artifacts.outputs.get(phaseId)!;
    });
  }

  reopenPhase(actor: WorkflowActor, phaseId: string, raw: unknown) {
    const input = parseWorkspaceInput(reopenPhaseSchema, raw);
    return this.repository.withProject(actor, true, async (session) => {
      const roadmap = current(session, input.expectedRevision);
      const phase = getPhase(roadmap, phaseId);
      if (phase.status !== 'Approved' || !session.impacts.has(phaseId))
        workspaceConflict('Chỉ mở lại phase đã duyệt đang cần xem lại.');
      const blockers = phaseBlockers(roadmap, phase, session.sources);
      if (blockers.length) prerequisitesNotMet(blockers);
      await savePhase(session, roadmap, phase, 'Running', 'phase_reopened', input.note);
      return workflowView(session);
    });
  }
}

export type PhaseDetail = Awaited<ReturnType<WorkflowService['readPhase']>>;
