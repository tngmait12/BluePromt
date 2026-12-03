import {
  parseWorkspaceInput,
  workspaceConflict,
  workspaceNotFound,
} from '@/modules/workspace/domain/workspace-contract';
import { AppError } from '@/shared/errors/app-error';
import {
  customTemplateSchema,
  editRoadmapSchema,
  generateRoadmapSchema,
  phaseMutationSchema,
  type Phase,
  type Roadmap,
  type WorkflowActor,
} from '../domain/workflow-contract';
import type { WorkflowRepository, WorkflowSession } from '../domain/workflow-repository';
import {
  assertApplicable,
  assertCanGeneratePhasePrompt,
  assertPhaseTransition,
  roadmapPresentation,
  validateGraph,
} from '../domain/workflow-rules';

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
      const phase = roadmap.phases.find((p) => p.id === phaseId) ?? workspaceNotFound();
      const fromStatus = phase.status;
      if (input.action === 'transition') {
        assertPhaseTransition(roadmap, phase, input.status, session.sources);
        phase.status = input.status;
      } else {
        if (phase.status !== 'Running')
          workspaceConflict('Chỉ ghi deliverables khi phase đang Running.');
        if (
          new Set(input.outputs.map((o) => o.deliverableKey)).size !== input.outputs.length ||
          input.outputs.some((o) => !phase.deliverables.some((d) => d.key === o.deliverableKey))
        )
          throw new AppError({
            code: 'VALIDATION_ERROR',
            statusCode: 400,
            message: 'Deliverable không tồn tại hoặc bị trùng.',
          });
        phase.outputs = input.outputs;
      }
      await session.saveRoadmap(
        { ...roadmap, revision: roadmap.revision + 1 },
        {
          action: input.action,
          phaseKey: phase.key,
          fromStatus,
          toStatus: phase.status,
          note: input.action === 'transition' ? input.note : 'Owner cập nhật deliverables.',
        },
      );
      return workflowView(session);
    });
  }

  checkPromptPrerequisites(actor: WorkflowActor, phaseId: string) {
    return this.repository.withProject(actor, false, async (session) => {
      if (session.project.status === 'archived')
        workspaceConflict('Project đã lưu trữ, chỉ có thể đọc.');
      const roadmap = current(session);
      const phase = roadmap.phases.find((p) => p.id === phaseId) ?? workspaceNotFound();
      assertCanGeneratePhasePrompt(roadmap, phase, session.sources);
      return { eligible: true, revision: roadmap.revision, phaseId: phase.id };
    });
  }
}
