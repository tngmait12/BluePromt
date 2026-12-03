import 'server-only';
import { and, asc, desc, eq, isNull, notInArray, or } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  documentVersions,
  phaseDependencies,
  projectDocuments,
  projectPhases,
  projectWorkflows,
  workflowEvents,
  workflowTemplates,
} from '@/infrastructure/db/schema';
import {
  ownedProject,
  readProjectContext,
  requireActive,
} from '@/modules/workspace/infrastructure/drizzle-workspace-repository';
import { projectSpecificationContext } from '@/modules/workspace/domain/specification-content';
import { workspaceNotFound } from '@/modules/workspace/domain/workspace-contract';
import type { Roadmap, WorkflowActor } from '../domain/workflow-contract';
import { workflowTemplateSchema } from '../domain/workflow-contract';
import type { WorkflowRepository, WorkflowSession } from '../domain/workflow-repository';
import { validateGraph } from '../domain/workflow-rules';
import { phaseImpacts } from '../application/phase-context';
import { readPhaseArtifacts } from './drizzle-phase-artifacts';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export class DrizzleWorkflowRepository implements WorkflowRepository {
  constructor(private readonly db: Database = getDb()) {}

  withProject<T>(
    actor: WorkflowActor,
    write: boolean,
    operation: (session: WorkflowSession) => Promise<T>,
    transaction?: Transaction,
  ): Promise<T> {
    const run = async (tx: Transaction) => {
      const project = await ownedProject(
        tx,
        actor.actorId,
        actor.projectId,
        write ? 'update' : 'share',
      );
      if (write) requireActive(project);
      const loaded = await readProjectContext(tx, project);
      const contextDigest = projectSpecificationContext(loaded).contextDigest;
      const templates = (
        await tx
          .select()
          .from(workflowTemplates)
          .where(
            or(
              isNull(workflowTemplates.projectId),
              eq(workflowTemplates.projectId, actor.projectId),
            ),
          )
          .orderBy(asc(workflowTemplates.key), asc(workflowTemplates.version))
      ).map((t) => ({ id: t.id, definition: workflowTemplateSchema.parse(t.definition) }));
      const [header] = await tx
        .select()
        .from(projectWorkflows)
        .where(eq(projectWorkflows.projectId, actor.projectId));
      const rows = await tx
        .select()
        .from(projectPhases)
        .where(eq(projectPhases.projectId, actor.projectId))
        .orderBy(asc(projectPhases.order));
      const edges = await tx
        .select()
        .from(phaseDependencies)
        .where(eq(phaseDependencies.projectId, actor.projectId));
      const phaseKeys = new Map(rows.map((p) => [p.id, p.key]));
      const roadmap: Roadmap | null = header
        ? {
            ...header,
            template:
              templates.find((t) => t.id === header.templateId)?.definition ?? workspaceNotFound(),
            phases: rows.map((p) => ({
              id: p.id,
              key: p.key,
              order: p.order,
              title: p.title,
              objective: p.objective,
              inputs: p.inputs,
              deliverables: p.deliverables,
              acceptanceCriteria: p.acceptanceCriteria,
              status: p.status,
              outputs: p.outputs,
            })),
            dependencies: edges.map((e) => ({
              phaseKey: phaseKeys.get(e.phaseId) ?? workspaceNotFound(),
              dependsOnPhaseKey: phaseKeys.get(e.dependsOnPhaseId) ?? workspaceNotFound(),
              reason: e.reason,
            })),
          }
        : null;
      const docs = await tx
        .select({ document: projectDocuments, version: documentVersions })
        .from(projectDocuments)
        .leftJoin(
          documentVersions,
          and(
            eq(documentVersions.documentId, projectDocuments.id),
            eq(documentVersions.versionNumber, projectDocuments.latestVersionNumber),
          ),
        )
        .where(eq(projectDocuments.projectId, actor.projectId));
      const artifacts = await readPhaseArtifacts(tx, actor, write);
      const session: WorkflowSession = {
        project: loaded.context.project,
        context: loaded.context,
        decisionVersions: loaded.decisionVersions,
        artifacts,
        impacts: new Map(),
        roadmap,
        templates,
        sources: {
          brief: loaded.context.sourceBrief,
          confirmedRequirementCount: loaded.context.requirements.confirmed.length,
          clarificationBlocked: loaded.context.readiness?.canContinue === false,
          documents: docs.map(({ document, version }) => ({
            id: document.id,
            docType: document.docType,
            version: document.latestVersionNumber,
            approved: version?.reviewStatus === 'approved',
            stale: document.contextStale || version?.payload?.contextDigest !== contextDigest,
            content: version?.contentMd ?? '',
          })),
        },
        events: (
          await tx
            .select()
            .from(workflowEvents)
            .where(eq(workflowEvents.projectId, actor.projectId))
            .orderBy(desc(workflowEvents.revision))
        ).map(({ createdAt, ...event }) => ({ ...event, createdAt: createdAt.toISOString() })),
        createTemplate: async (definition) => {
          if (!write) throw new Error('Read-only workflow session');
          const [row] = await tx
            .insert(workflowTemplates)
            .values({
              projectId: actor.projectId,
              key: definition.key,
              version: definition.version,
              scope: 'project',
              definition,
            })
            .returning();
          const record = { id: row!.id, definition };
          session.templates.push(record);
          return record;
        },
        saveRoadmap: async (next, event) => {
          if (!write) throw new Error('Read-only workflow session');
          validateGraph(next);
          await tx
            .insert(projectWorkflows)
            .values({
              projectId: actor.projectId,
              templateId: next.templateId,
              projectType: next.projectType,
              revision: next.revision,
            })
            .onConflictDoUpdate({
              target: projectWorkflows.projectId,
              set: { revision: next.revision },
            });
          await tx
            .delete(phaseDependencies)
            .where(eq(phaseDependencies.projectId, actor.projectId));
          await tx.delete(projectPhases).where(
            and(
              eq(projectPhases.projectId, actor.projectId),
              notInArray(
                projectPhases.id,
                next.phases.map((p) => p.id),
              ),
            ),
          );
          for (const phase of next.phases) {
            await tx
              .insert(projectPhases)
              .values({ ...phase, projectId: actor.projectId })
              .onConflictDoUpdate({ target: projectPhases.id, set: { ...phase } });
          }
          const ids = new Map(next.phases.map((p) => [p.key, p.id]));
          if (next.dependencies.length)
            await tx.insert(phaseDependencies).values(
              next.dependencies.map((d) => ({
                projectId: actor.projectId,
                phaseId: ids.get(d.phaseKey)!,
                dependsOnPhaseId: ids.get(d.dependsOnPhaseKey)!,
                reason: d.reason,
              })),
            );
          const [saved] = await tx
            .insert(workflowEvents)
            .values({
              ...event,
              projectId: actor.projectId,
              revision: next.revision,
              actorId: actor.actorId,
            })
            .returning();
          session.events.unshift({ ...saved!, createdAt: saved!.createdAt.toISOString() });
          session.roadmap = next;
          updateImpacts();
        },
      };
      function updateImpacts() {
        session.impacts = session.roadmap
          ? phaseImpacts(
              session.roadmap,
              { ...session, outputs: artifacts.outputs },
              artifacts.prompts,
            )
          : new Map();
        session.sources.impactedPhaseIds = new Set(session.impacts.keys());
      }
      updateImpacts();
      return operation(session);
    };
    return transaction ? run(transaction) : this.db.transaction(run);
  }
}
