import { AppError } from '@/shared/errors/app-error';
import type {
  Phase,
  PhaseOutput,
  PhaseStatus,
  Roadmap,
  WorkflowGraph,
  WorkflowSources,
  WorkflowTemplate,
  ProjectType,
} from './workflow-contract';

function invalid(message: string): never {
  throw new AppError({ code: 'VALIDATION_ERROR', statusCode: 400, message });
}
export function prerequisitesNotMet(blockers: string[]): never {
  throw new AppError({
    code: 'PREREQUISITE_NOT_MET',
    statusCode: 409,
    message: 'Phase chưa đủ điều kiện.',
    details: blockers.map((issue) => ({ field: 'prerequisites', issue })),
  });
}
function unique(values: (string | number)[], label: string) {
  if (new Set(values).size !== values.length) invalid(`${label} không được trùng.`);
}

export function assertPhaseOutputs(phase: Phase, outputs: PhaseOutput[]) {
  unique(
    outputs.map((o) => o.deliverableKey),
    'Deliverable key',
  );
  if (outputs.some((o) => !phase.deliverables.some((d) => d.key === o.deliverableKey)))
    invalid('Deliverable không tồn tại.');
}

/** Kahn layers describe possible concurrency; display order never creates an edge. */
export function validateGraph(graph: WorkflowGraph): string[][] {
  unique(
    graph.phases.map((p) => p.key),
    'Phase key',
  );
  unique(
    graph.phases.map((p) => p.order),
    'Phase order',
  );
  const phases = new Map(graph.phases.map((p) => [p.key, p]));
  const pending = new Map(graph.phases.map((p) => [p.key, new Set<string>()]));
  unique(
    graph.dependencies.map((d) => `${d.phaseKey}:${d.dependsOnPhaseKey}`),
    'Dependency',
  );
  for (const edge of graph.dependencies) {
    if (!phases.has(edge.phaseKey) || !phases.has(edge.dependsOnPhaseKey))
      invalid('Dependency phải thuộc cùng roadmap.');
    if (edge.phaseKey === edge.dependsOnPhaseKey) invalid('Phase không thể phụ thuộc chính nó.');
    pending.get(edge.phaseKey)!.add(edge.dependsOnPhaseKey);
  }
  for (const phase of graph.phases) {
    unique(
      phase.inputs.map((i) => i.key),
      'Input key',
    );
    unique(
      phase.deliverables.map((d) => d.key),
      'Deliverable key',
    );
    for (const input of phase.inputs) {
      if (input.kind !== 'phase_output') continue;
      const source = phases.get(input.phaseKey);
      if (!source?.deliverables.some((d) => d.key === input.deliverableKey))
        invalid('Input phải tham chiếu deliverable có thật.');
      if (!pending.get(phase.key)!.has(input.phaseKey))
        invalid('Input từ phase khác phải có dependency tường minh.');
    }
  }
  const layers: string[][] = [];
  while (pending.size) {
    const layer = graph.phases
      .filter((p) => pending.has(p.key) && pending.get(p.key)!.size === 0)
      .sort((a, b) => a.order - b.order)
      .map((p) => p.key);
    if (!layer.length)
      throw new AppError({
        code: 'INVALID_DEPENDENCY_CYCLE',
        statusCode: 400,
        message: 'Đồ thị phụ thuộc chứa chu trình.',
      });
    layers.push(layer);
    for (const key of layer) pending.delete(key);
    for (const deps of pending.values()) for (const key of layer) deps.delete(key);
  }
  return layers;
}

export function assertApplicable(template: WorkflowTemplate, projectType: ProjectType) {
  validateGraph(template);
  if (!template.applicability.projectTypes.includes(projectType))
    invalid('Template không phù hợp loại project đã chọn. Hãy tạo template tùy chỉnh.');
}

export function phaseBlockers(roadmap: Roadmap, phase: Phase, sources: WorkflowSources): string[] {
  const blockers: string[] = [];
  for (const edge of roadmap.dependencies.filter((d) => d.phaseKey === phase.key)) {
    const prerequisite = roadmap.phases.find((p) => p.key === edge.dependsOnPhaseKey);
    if (prerequisite?.status !== 'Approved')
      blockers.push(
        `${prerequisite?.title ?? edge.dependsOnPhaseKey} phải Approved (hiện tại: ${prerequisite?.status ?? 'thiếu'}).`,
      );
    else if (sources.impactedPhaseIds?.has(prerequisite.id))
      blockers.push(`${prerequisite.title} cần được xem lại và duyệt phiên bản hiện tại.`);
  }
  if (sources.clarificationBlocked)
    blockers.push('Còn câu hỏi làm rõ bắt buộc chưa được xác nhận.');
  for (const input of phase.inputs.filter((i) => i.required)) {
    let present = false;
    switch (input.kind) {
      case 'brief':
        present = !!sources.brief.trim();
        break;
      case 'confirmed_requirements':
        present = sources.confirmedRequirementCount > 0;
        break;
      case 'document':
        present = sources.documents.some(
          (d) => d.docType === input.docType && d.approved && !d.stale && !!d.content.trim(),
        );
        break;
      case 'phase_output': {
        const source = roadmap.phases.find((p) => p.key === input.phaseKey);
        present =
          source?.status === 'Approved' &&
          !!source.outputs.find((o) => o.deliverableKey === input.deliverableKey)?.content.trim();
        break;
      }
    }
    if (!present) blockers.push(`Thiếu input bắt buộc: ${input.label}.`);
  }
  return blockers;
}

export const transitions: Record<PhaseStatus, readonly PhaseStatus[]> = {
  Draft: ['Ready', 'Blocked', 'Skipped'],
  Ready: ['Running', 'Draft', 'Blocked', 'Skipped'],
  Running: ['Review', 'Blocked', 'Failed'],
  Review: ['Approved', 'Running', 'Blocked', 'Failed'],
  Approved: [],
  Blocked: ['Draft', 'Ready', 'Skipped'],
  Failed: ['Draft', 'Ready', 'Skipped'],
  Skipped: ['Draft'],
};

export function assertPhaseTransition(
  roadmap: Roadmap,
  phase: Phase,
  target: PhaseStatus,
  sources: WorkflowSources,
) {
  if (!transitions[phase.status].includes(target))
    throw new AppError({
      code: 'CONFLICT_STATE',
      statusCode: 409,
      message: `Không thể chuyển ${phase.status} → ${target}.`,
    });
  if (['Ready', 'Running', 'Review', 'Approved'].includes(target)) {
    const blockers = phaseBlockers(roadmap, phase, sources);
    if (['Review', 'Approved'].includes(target)) {
      for (const deliverable of phase.deliverables)
        if (!phase.outputs.some((o) => o.deliverableKey === deliverable.key && o.content.trim()))
          blockers.push(`Thiếu deliverable: ${deliverable.label}.`);
    }
    if (blockers.length) prerequisitesNotMet(blockers);
  }
}

/** Mandatory entry gate for Prompt 22; no prompt/snapshot is created by Prompt 21. */
export function assertCanGeneratePhasePrompt(
  roadmap: Roadmap,
  phase: Phase,
  sources: WorkflowSources,
) {
  const blockers = phaseBlockers(roadmap, phase, sources);
  if (!['Ready', 'Running'].includes(phase.status))
    blockers.push('Phase phải ở trạng thái Ready hoặc Running.');
  if (blockers.length) prerequisitesNotMet(blockers);
}

export function roadmapPresentation(roadmap: Roadmap, sources: WorkflowSources) {
  const layers = validateGraph(roadmap);
  return {
    layers: layers.map((phaseKeys, index) => ({
      index: index + 1,
      phaseKeys,
      explanation:
        phaseKeys.length > 1
          ? 'Các phase trong nhóm không phụ thuộc nhau, có thể làm song song khi đủ đầu vào và prerequisite đã Approved.'
          : 'Phase thực hiện sau các prerequisite được ghi trong quan hệ phụ thuộc; số thứ tự chỉ dùng để trình bày.',
    })),
    phases: roadmap.phases.map((phase) => {
      const blockers = phaseBlockers(roadmap, phase, sources);
      return {
        key: phase.key,
        blockers,
        contextStale: sources.impactedPhaseIds?.has(phase.id) ?? false,
        canGeneratePrompt: ['Ready', 'Running'].includes(phase.status) && !blockers.length,
      };
    }),
  };
}
