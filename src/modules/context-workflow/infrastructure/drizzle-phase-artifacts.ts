import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '@/infrastructure/db/client';
import {
  contextSnapshots,
  phaseApprovals,
  phaseOutputVersions,
  phasePrompts,
  promptExecutions,
  prompts,
  promptVersions,
} from '@/infrastructure/db/schema';
import { workspaceNotFound } from '@/modules/workspace/domain/workspace-contract';
import type { PhaseOutputVersion, PhasePrompt } from '../domain/phase-context-contract';
import { phaseExecutionInstruction } from '../domain/phase-prompt-template';
import type { WorkflowActor } from '../domain/workflow-contract';
import type { PhaseArtifacts } from '../domain/workflow-repository';
import { attachSubmission, checkpointApproval } from './drizzle-durable-state';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

function toPrompt({
  prompt,
  snapshot,
}: {
  prompt: typeof phasePrompts.$inferSelect;
  snapshot: typeof contextSnapshots.$inferSelect;
}): PhasePrompt {
  return {
    id: prompt.id,
    phaseId: prompt.phaseId,
    promptId: prompt.promptId,
    promptVersionId: prompt.promptVersionId,
    version: prompt.version,
    snapshot: {
      id: snapshot.id,
      templateVersion: snapshot.templateVersion,
      payload: snapshot.payload,
      sourceDigest: snapshot.sourceDigest,
      budget: snapshot.budget,
      estimatedTokens: snapshot.estimatedTokens,
      createdAt: snapshot.createdAt.toISOString(),
    },
  };
}

function toOutput({
  output,
  approval,
}: {
  output: typeof phaseOutputVersions.$inferSelect;
  approval: typeof phaseApprovals.$inferSelect | null;
}): PhaseOutputVersion {
  return {
    id: output.id,
    phaseId: output.phaseId,
    phasePromptId: output.phasePromptId,
    executionId: output.executionId,
    version: output.version,
    deliverables: output.deliverables,
    createdAt: output.createdAt.toISOString(),
    approval: approval && {
      outputId: approval.outputId,
      actorId: approval.actorId,
      decision: approval.decision,
      note: approval.note,
      createdAt: approval.createdAt.toISOString(),
    },
  };
}

export async function readPhaseArtifacts(
  tx: Transaction,
  actor: WorkflowActor,
  write: boolean,
): Promise<PhaseArtifacts> {
  const promptFields = { prompt: phasePrompts, snapshot: contextSnapshots };
  const outputFields = { output: phaseOutputVersions, approval: phaseApprovals };
  const [latestPrompts, latestOutputs] = await Promise.all([
    tx
      .selectDistinctOn([phasePrompts.phaseId], promptFields)
      .from(phasePrompts)
      .innerJoin(contextSnapshots, eq(contextSnapshots.id, phasePrompts.contextSnapshotId))
      .where(eq(phasePrompts.projectId, actor.projectId))
      .orderBy(phasePrompts.phaseId, desc(phasePrompts.version)),
    tx
      .selectDistinctOn([phaseOutputVersions.phaseId], outputFields)
      .from(phaseOutputVersions)
      .leftJoin(phaseApprovals, eq(phaseApprovals.outputId, phaseOutputVersions.id))
      .where(eq(phaseOutputVersions.projectId, actor.projectId))
      .orderBy(phaseOutputVersions.phaseId, desc(phaseOutputVersions.version)),
  ]);
  const promptHeads = new Map(latestPrompts.map((row) => [row.prompt.phaseId, toPrompt(row)]));
  const outputHeads = new Map(latestOutputs.map((row) => [row.output.phaseId, toOutput(row)]));
  function assertWritable() {
    if (!write) throw new Error('Read-only workflow session');
  }
  return {
    prompts: promptHeads,
    outputs: outputHeads,
    async history(phaseId) {
      const promptScope = and(
        eq(phasePrompts.projectId, actor.projectId),
        eq(phasePrompts.phaseId, phaseId),
      );
      const [promptRows, outputRows, executions] = await Promise.all([
        tx
          .select(promptFields)
          .from(phasePrompts)
          .innerJoin(contextSnapshots, eq(contextSnapshots.id, phasePrompts.contextSnapshotId))
          .where(promptScope)
          .orderBy(desc(phasePrompts.version)),
        tx
          .select(outputFields)
          .from(phaseOutputVersions)
          .leftJoin(phaseApprovals, eq(phaseApprovals.outputId, phaseOutputVersions.id))
          .where(
            and(
              eq(phaseOutputVersions.projectId, actor.projectId),
              eq(phaseOutputVersions.phaseId, phaseId),
            ),
          )
          .orderBy(desc(phaseOutputVersions.version)),
        tx
          .select({
            id: promptExecutions.id,
            phasePromptId: phasePrompts.id,
            status: promptExecutions.status,
            createdAt: promptExecutions.createdAt,
          })
          .from(phasePrompts)
          .innerJoin(
            promptExecutions,
            eq(promptExecutions.promptVersionId, phasePrompts.promptVersionId),
          )
          .where(and(promptScope, eq(promptExecutions.userId, actor.actorId)))
          .orderBy(desc(promptExecutions.createdAt), desc(promptExecutions.id)),
      ]);
      return {
        prompts: promptRows.map(toPrompt),
        outputs: outputRows.map(toOutput),
        executions: executions.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      };
    },
    async createPrompt(input) {
      assertWritable();
      const scope = { projectId: actor.projectId, phaseId: input.phaseId };
      const [snapshot] = await tx
        .insert(contextSnapshots)
        .values({ ...scope, ...input.snapshot })
        .returning();
      const [saved] = await tx
        .insert(prompts)
        .values({
          userId: actor.actorId,
          title: input.title,
          taskType: 'general',
          latestVersionNumber: 1,
        })
        .returning({ id: prompts.id });
      const [version] = await tx
        .insert(promptVersions)
        .values({
          promptId: saved!.id,
          versionNumber: 1,
          content: input.content,
          systemPrompt: phaseExecutionInstruction,
          sourceType: 'workspace',
          changeSummary: 'Phase prompt generated from an immutable context snapshot.',
        })
        .returning({ id: promptVersions.id });
      const [prompt] = await tx
        .insert(phasePrompts)
        .values({
          ...scope,
          version: input.version,
          contextSnapshotId: snapshot!.id,
          promptId: saved!.id,
          promptVersionId: version!.id,
        })
        .returning();
      const result = toPrompt({ prompt: prompt!, snapshot: snapshot! });
      promptHeads.set(input.phaseId, result);
      return result;
    },
    async createOutput(input) {
      assertWritable();
      const [output] = await tx
        .insert(phaseOutputVersions)
        .values({ projectId: actor.projectId, ...input })
        .returning();
      await attachSubmission(tx, output!);
      const result = toOutput({ output: output!, approval: null });
      outputHeads.set(input.phaseId, result);
      return result;
    },
    async createApproval(phaseId, input) {
      assertWritable();
      const [approval] = await tx
        .insert(phaseApprovals)
        .values({ projectId: actor.projectId, phaseId, actorId: actor.actorId, ...input })
        .returning();
      await checkpointApproval(tx, actor.projectId, phaseId, input);
      const current = outputHeads.get(phaseId)!;
      outputHeads.set(phaseId, {
        ...current,
        approval: {
          ...input,
          actorId: actor.actorId,
          createdAt: approval!.createdAt.toISOString(),
        },
      });
    },
    async assertExecutionOutput(executionId, promptVersionId) {
      const [row] = await tx
        .select({ id: promptExecutions.id })
        .from(promptExecutions)
        .where(
          and(
            eq(promptExecutions.id, executionId),
            eq(promptExecutions.userId, actor.actorId),
            eq(promptExecutions.promptVersionId, promptVersionId),
            eq(promptExecutions.status, 'succeeded'),
          ),
        );
      if (!row) workspaceNotFound();
    },
  };
}
