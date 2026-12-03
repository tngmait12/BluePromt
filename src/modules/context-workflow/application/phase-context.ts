import { createHash } from 'node:crypto';
import type { ProjectContext } from '@/modules/workspace/domain/workspace-repository';
import { AppError } from '@/shared/errors/app-error';
import type {
  ContextItem,
  ContextSelection,
  PhaseOutputVersion,
  PhasePrompt,
  SnapshotPayload,
} from '../domain/phase-context-contract';
import { phaseExecutionInstruction, renderPhasePrompt } from '../domain/phase-prompt-template';
import type { Phase, Roadmap, WorkflowSources } from '../domain/workflow-contract';
import { validateGraph } from '../domain/workflow-rules';

export type PhaseContextSources = {
  context: ProjectContext;
  decisionVersions: ReadonlyMap<string, string>;
  sources: WorkflowSources;
  outputs: ReadonlyMap<string, PhaseOutputVersion>;
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, field]) => `${JSON.stringify(key)}:${canonical(field)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function digest(value: unknown) {
  return createHash('sha256').update(canonical(value)).digest('hex');
}

export function selectionOptions(context: ProjectContext) {
  return {
    requirements: [
      ...context.requirements.confirmed,
      ...context.requirements.assumed,
      ...context.requirements.pending,
    ],
    decisions: [
      ...context.decisions.Confirmed,
      ...context.decisions.Assumed,
      ...context.decisions.Pending,
    ],
  };
}

function approvedOutput(phase: Phase | undefined, outputs: PhaseContextSources['outputs']) {
  if (phase?.status !== 'Approved') return null;
  const current = outputs.get(phase.id);
  if (current) {
    return current.approval?.decision === 'approved'
      ? {
          sourceId: current.id,
          version: String(current.version),
          deliverables: current.deliverables,
        }
      : null;
  }
  // Preserve existing Prompt 21 approvals and identify their retained source by content.
  return {
    sourceId: phase.id,
    version: `legacy:${digest(phase.outputs)}`,
    deliverables: phase.outputs,
  };
}

export function selectPhaseContext(
  roadmap: Roadmap,
  phase: Phase,
  available: PhaseContextSources,
  selection: ContextSelection,
) {
  const { context, decisionVersions, sources, outputs } = available;
  const options = selectionOptions(context);
  const declaredRequirements = phase.inputs.some((i) => i.kind === 'confirmed_requirements');
  const selectedRequirements =
    selection.requirementIds === undefined
      ? declaredRequirements
        ? context.requirements.confirmed
        : []
      : options.requirements.filter((r) => selection.requirementIds!.includes(r.id));
  const selectedDecisions = options.decisions.filter((d) => selection.decisionIds.includes(d.id));
  const missingSelection =
    (selection.requirementIds !== undefined &&
      selectedRequirements.length !== selection.requirementIds.length) ||
    selectedDecisions.length !== selection.decisionIds.length;
  const projectMetadata = JSON.stringify({ name: context.project.name, type: roadmap.projectType });
  const items: ContextItem[] = [
    {
      category: 'project',
      sourceId: roadmap.projectId,
      version: digest(projectMetadata),
      field: 'identity',
      label: 'Project',
      content: projectMetadata,
    },
    ...selectedRequirements.map((requirement): ContextItem => ({
      category: 'requirement',
      sourceId: requirement.id,
      version: requirement.updatedAt,
      label: `${requirement.code} · ${requirement.title}`,
      content: JSON.stringify({
        category: requirement.category,
        priority: requirement.priority,
        description: requirement.description,
      }),
      status: requirement.status,
    })),
    ...selectedDecisions.map((decision): ContextItem => ({
      category: 'decision',
      sourceId: decision.id,
      version: decisionVersions.get(decision.id) ?? digest(decision),
      label: `${decision.code} · ${decision.topic}`,
      content: decision.text,
      status: decision.status,
    })),
  ];
  const phases = new Map(roadmap.phases.map((p) => [p.key, p]));
  const dependencies = roadmap.dependencies
    .filter((edge) => edge.phaseKey === phase.key)
    .map((edge) => {
      const upstream = phases.get(edge.dependsOnPhaseKey)!;
      const output = approvedOutput(upstream, outputs);
      return {
        phaseId: upstream.id,
        title: upstream.title,
        reason: edge.reason,
        approvedVersion: output ? `${output.sourceId}:${output.version}` : null,
      };
    })
    .sort((a, b) => a.phaseId.localeCompare(b.phaseId));
  const unresolvedInputs: string[] = [];
  for (const input of phase.inputs) {
    let present = false;
    switch (input.kind) {
      case 'brief':
        present = Boolean(sources.brief.trim());
        if (present)
          items.push({
            category: 'project',
            sourceId: roadmap.projectId,
            version: String(context.project.briefRevision),
            field: 'brief',
            label: input.label,
            content: sources.brief,
          });
        break;
      case 'confirmed_requirements':
        present = selectedRequirements.some((r) => r.status === 'confirmed');
        break;
      case 'document': {
        const doc = sources.documents.find(
          (d) => d.docType === input.docType && d.approved && !d.stale && d.content.trim(),
        );
        present = Boolean(doc);
        if (doc)
          items.push({
            category: 'document',
            sourceId: doc.id,
            version: String(doc.version),
            field: doc.docType,
            label: input.label,
            content: doc.content,
          });
        break;
      }
      case 'phase_output': {
        const output = approvedOutput(phases.get(input.phaseKey), outputs);
        const deliverable = output?.deliverables.find(
          (d) => d.deliverableKey === input.deliverableKey && d.content.trim(),
        );
        present = Boolean(deliverable);
        if (output && deliverable)
          items.push({
            category: 'execution_output',
            sourceId: output.sourceId,
            version: output.version,
            field: deliverable.deliverableKey,
            label: input.label,
            content: deliverable.content,
          });
        break;
      }
    }
    if (!present) unresolvedInputs.push(input.label);
  }
  items.sort((a, b) => itemKey(a).localeCompare(itemKey(b)));
  const payload: SnapshotPayload = {
    selection,
    phase: {
      key: phase.key,
      title: phase.title,
      objective: phase.objective,
      inputs: phase.inputs,
      deliverables: phase.deliverables,
      acceptanceCriteria: phase.acceptanceCriteria,
    },
    workflowTemplate: `${roadmap.template.key}@${roadmap.template.version}`,
    dependencies,
    items,
    unresolvedInputs,
  };
  return {
    payload,
    missingSelection,
    hasConfirmedRequirement: selectedRequirements.some((r) => r.status === 'confirmed'),
  };
}

function itemKey(item: ContextItem) {
  return `${item.category}:${item.sourceId}:${item.field ?? ''}:${item.label}`;
}

export function phaseImpacts(
  roadmap: Roadmap,
  available: PhaseContextSources,
  prompts: ReadonlyMap<string, PhasePrompt>,
) {
  const impacts = new Map<string, string[]>();
  const phases = new Map(roadmap.phases.map((phase) => [phase.key, phase]));
  for (const key of validateGraph(roadmap).flat()) {
    const phase = phases.get(key)!;
    const snapshot = prompts.get(phase.id)?.snapshot;
    const reasons: string[] = [];
    if (snapshot) {
      const { payload } = selectPhaseContext(roadmap, phase, available, snapshot.payload.selection);
      if (digest(payload) !== snapshot.sourceDigest) {
        const before = new Map(snapshot.payload.items.map((item) => [itemKey(item), item]));
        const after = new Map(payload.items.map((item) => [itemKey(item), item]));
        for (const ref of new Set([...before.keys(), ...after.keys()])) {
          const previous = before.get(ref);
          const current = after.get(ref);
          if (!previous || !current || digest(previous) !== digest(current))
            reasons.push(`Nguồn đã thay đổi: ${(current ?? previous)!.label}.`);
        }
        if (!reasons.length)
          reasons.push('Phạm vi, đầu vào hoặc phiên bản prerequisite đã thay đổi.');
      }
    }
    for (const edge of roadmap.dependencies.filter((d) => d.phaseKey === key)) {
      const upstream = phases.get(edge.dependsOnPhaseKey)!;
      if (impacts.has(upstream.id)) reasons.push(`Prerequisite cần xem lại: ${upstream.title}.`);
    }
    if (reasons.length) impacts.set(phase.id, [...new Set(reasons)]);
  }
  return impacts;
}

export function buildPhasePrompt(payload: SnapshotPayload, budget: number) {
  const content = renderPhasePrompt(payload);
  // Use the existing execution pipeline's conservative UTF-8 byte estimate and envelope allowance.
  const estimatedTokens = Buffer.byteLength(content + phaseExecutionInstruction, 'utf8') + 1024;
  if (estimatedTokens > budget) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      statusCode: 422,
      message: `Ngữ cảnh ước tính ${estimatedTokens} token, vượt ngân sách ${budget}. Hãy giảm phạm vi đầu vào hoặc tăng ngân sách.`,
    });
  }
  return { content, estimatedTokens, sourceDigest: digest(payload) };
}
