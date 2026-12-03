import { randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  documentOperations,
  documentVersions,
  projectDocuments,
  specificationDispatches,
  usageQuotas,
} from '@/infrastructure/db/schema';
import { quotaSnapshot } from '@/modules/ai-execution/infrastructure/drizzle-execution-repository';
import {
  checkExecutionQuota,
  reconcileExecutionTokens,
} from '@/modules/ai-execution/application/usage-quota-service';
import type { NormalizedAIUsage } from '@/modules/ai-execution/domain/provider-port';
import { projectSpecificationContext, sectionSources } from '../domain/specification-content';
import { findSpecificationTemplate } from '../domain/specification-contract';
import { workspaceConflict, workspaceNotFound } from '../domain/workspace-contract';
import { ownedProject, readProjectContext, requireActive } from './drizzle-workspace-repository';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Version = typeof documentVersions.$inferSelect;
type Header = typeof projectDocuments.$inferSelect;
export type DocumentTarget = { documentId: string; expectedVersionNumber: number };
export type WriteVersion = Pick<
  Version,
  'operation' | 'reviewStatus' | 'contentMd' | 'payload' | 'generationMeta'
>;
export type SpecificationActor = { actorId: string; projectId: string };
type Claim = { id: string; attempt: string };

async function document(tx: Transaction, projectId: string, documentId: string, write = false) {
  const query = tx
    .select()
    .from(projectDocuments)
    .where(and(eq(projectDocuments.projectId, projectId), eq(projectDocuments.id, documentId)));
  const [row] = await (write ? query.for('update') : query);
  return row ?? workspaceNotFound();
}

async function currentVersion(tx: Transaction, row: Header) {
  const [head] = await tx
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, row.id))
    .orderBy(desc(documentVersions.versionNumber))
    .limit(1);
  if ((head?.versionNumber ?? 0) !== row.latestVersionNumber)
    workspaceConflict('Lịch sử tài liệu không khớp phiên bản hiện hành.');
  return head ?? null;
}

async function getTarget(
  tx: Transaction,
  projectId: string,
  target: DocumentTarget | null,
  write = false,
) {
  if (!target) return { header: null, head: null };
  const header = await document(tx, projectId, target.documentId, write);
  if (header.latestVersionNumber !== target.expectedVersionNumber)
    workspaceConflict('Phiên bản hiện hành đã thay đổi.');
  return { header, head: await currentVersion(tx, header) };
}

export class DrizzleSpecificationRepository {
  constructor(private readonly db: Database = getDb()) {}

  async versions(actor: SpecificationActor, documentId: string, number?: number) {
    return this.db.transaction(async (tx) => {
      await ownedProject(tx, actor.actorId, actor.projectId, 'share');
      await document(tx, actor.projectId, documentId);
      const versions = await tx
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.documentId, documentId),
            number === undefined ? undefined : eq(documentVersions.versionNumber, number),
          ),
        )
        .orderBy(desc(documentVersions.versionNumber));
      return number === undefined ? { versions } : { version: versions[0] ?? workspaceNotFound() };
    });
  }

  async versionSummaries(actor: SpecificationActor, documentId: string) {
    return this.db.transaction(async (tx) => {
      await ownedProject(tx, actor.actorId, actor.projectId, 'share');
      await document(tx, actor.projectId, documentId);
      const versions = await tx
        .select({
          versionNumber: documentVersions.versionNumber,
          reviewStatus: documentVersions.reviewStatus,
          createdAt: documentVersions.createdAt,
        })
        .from(documentVersions)
        .where(eq(documentVersions.documentId, documentId))
        .orderBy(desc(documentVersions.versionNumber));
      return { versions };
    });
  }

  async sectionEditingSources(
    actor: SpecificationActor,
    target: DocumentTarget,
    sectionKey: string,
  ) {
    const { head, context } = await this.read(actor, target);
    const payload = head?.payload;
    if (!payload || payload.contextDigest !== context.contextDigest) {
      return workspaceConflict('Hãy sinh lại từ ngữ cảnh mới trước khi sửa.');
    }
    const template = findSpecificationTemplate(
      payload.docType,
      payload.templateVersion,
      payload.configDigest,
    );
    const section = template?.sections.find(({ key }) => key === sectionKey) ?? workspaceNotFound();
    return { sources: sectionSources(section, context) };
  }

  async read(actor: SpecificationActor, target: DocumentTarget | null) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actor.actorId, actor.projectId, 'share');
      requireActive(project);
      const targetState = await getTarget(tx, project.id, target);
      return {
        ...targetState,
        context: projectSpecificationContext(await readProjectContext(tx, project)),
      };
    });
  }

  async claim(actor: SpecificationActor, action: string, key: string, requestDigest: string) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actor.actorId, actor.projectId, 'update');
      const condition = and(
        eq(documentOperations.projectId, project.id),
        eq(documentOperations.actorUserId, actor.actorId),
        eq(documentOperations.action, action),
        eq(documentOperations.idempotencyKey, key),
      );
      const [existing] = await tx.select().from(documentOperations).where(condition);
      if (existing && existing.requestDigest !== requestDigest)
        workspaceConflict('Idempotency-Key đã dùng cho yêu cầu khác.');
      if (existing?.result) return { result: existing.result };
      requireActive(project);
      const now = Date.now();
      if (existing && existing.leaseUntil.getTime() > now) {
        return { result: { outcome: 'processing', operationId: existing.id } };
      }
      const attempt = randomUUID();
      const leaseUntil = new Date(now + 180_000);
      if (existing) {
        await tx.update(documentOperations).set({ attempt, leaseUntil }).where(condition);
        return { claim: { id: existing.id, attempt } };
      }
      const [created] = await tx
        .insert(documentOperations)
        .values({
          projectId: project.id,
          actorUserId: actor.actorId,
          action,
          idempotencyKey: key,
          requestDigest,
          attempt,
          leaseUntil,
        })
        .returning({ id: documentOperations.id });
      return { claim: { id: created!.id, attempt } };
    });
  }

  async release(claim: Claim) {
    await this.db
      .update(documentOperations)
      .set({ leaseUntil: new Date(0) })
      .where(
        and(
          eq(documentOperations.id, claim.id),
          eq(documentOperations.attempt, claim.attempt),
          sql`${documentOperations.result} IS NULL`,
        ),
      );
  }

  async reserveDispatch(actor: SpecificationActor, claim: Claim, id: string, tokens: number) {
    await this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actor.actorId, actor.projectId, 'share');
      requireActive(project);
      const [operation] = await tx
        .select()
        .from(documentOperations)
        .where(
          and(
            eq(documentOperations.id, claim.id),
            eq(documentOperations.attempt, claim.attempt),
            eq(documentOperations.actorUserId, actor.actorId),
            eq(documentOperations.projectId, project.id),
          ),
        )
        .for('update');
      if (!operation || operation.result || operation.leaseUntil.getTime() <= Date.now())
        workspaceConflict('Yêu cầu đã hết hiệu lực.');
      await tx.insert(usageQuotas).values({ userId: actor.actorId }).onConflictDoNothing();
      const [limits] = await tx
        .select()
        .from(usageQuotas)
        .where(eq(usageQuotas.userId, actor.actorId))
        .for('update');
      checkExecutionQuota(await quotaSnapshot(tx, actor.actorId, limits!, new Date()), tokens);
      await tx
        .insert(specificationDispatches)
        .values({ id, actorUserId: actor.actorId, operationId: claim.id, tokens });
    });
  }

  async reconcileDispatch(
    id: string,
    tokens: number,
    usage: NormalizedAIUsage,
    actor: SpecificationActor,
  ) {
    await this.db.transaction(async (tx) => {
      await tx
        .select({ userId: usageQuotas.userId })
        .from(usageQuotas)
        .where(eq(usageQuotas.userId, actor.actorId))
        .for('update');
      await tx
        .update(specificationDispatches)
        .set({ tokens: reconcileExecutionTokens(tokens, usage, true) })
        .where(
          and(
            eq(specificationDispatches.id, id),
            eq(specificationDispatches.actorUserId, actor.actorId),
          ),
        );
    });
  }

  async complete(
    actor: SpecificationActor,
    claim: Claim,
    target: DocumentTarget | null,
    contextDigest: string,
    outcome: { blockers: unknown[] } | { version: WriteVersion; title: string; docType: string },
  ) {
    return this.db.transaction(async (tx) => {
      const project = await ownedProject(tx, actor.actorId, actor.projectId, 'update');
      requireActive(project);
      const condition = and(
        eq(documentOperations.id, claim.id),
        eq(documentOperations.attempt, claim.attempt),
        eq(documentOperations.projectId, actor.projectId),
        eq(documentOperations.actorUserId, actor.actorId),
      );
      const [operation] = await tx.select().from(documentOperations).where(condition).for('update');
      if (!operation || operation.result || operation.leaseUntil.getTime() <= Date.now())
        workspaceConflict('Yêu cầu đã hết hiệu lực.');
      const { header, head } = await getTarget(tx, project.id, target, true);
      const context = projectSpecificationContext(await readProjectContext(tx, project));
      if (context.contextDigest !== contextDigest) workspaceConflict('Ngữ cảnh dự án đã thay đổi.');
      if ('blockers' in outcome) {
        const result = { outcome: 'blocked', blockers: outcome.blockers };
        await tx.update(documentOperations).set({ result }).where(condition);
        return result;
      }
      const doc =
        header ??
        (
          await tx
            .insert(projectDocuments)
            .values({
              projectId: project.id,
              title: outcome.title,
              docType: outcome.docType,
            })
            .returning()
        )[0]!;
      const versionNumber = (head?.versionNumber ?? 0) + 1;
      const [version] = await tx
        .insert(documentVersions)
        .values({
          ...outcome.version,
          actorUserId: actor.actorId,
          documentId: doc.id,
          versionNumber,
          parentVersionNumber: head?.versionNumber ?? null,
        })
        .returning();
      await tx
        .update(projectDocuments)
        .set({ latestVersionNumber: versionNumber, contextStale: false, updatedAt: new Date() })
        .where(eq(projectDocuments.id, doc.id));
      const generates =
        outcome.version.operation === 'generate' ||
        outcome.version.operation === 'regenerate_section';
      const result = { outcome: generates ? 'generated' : 'saved', documentId: doc.id, version };
      await tx.update(documentOperations).set({ result }).where(condition);
      return result;
    });
  }
}
