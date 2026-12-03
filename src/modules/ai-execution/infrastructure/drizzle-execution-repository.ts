import 'server-only';
import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { getDb, type Database } from '@/infrastructure/db/client';
import {
  aiModelCapabilities,
  aiModels,
  aiProviders,
  executionEvents,
  phasePrompts,
  promptExecutions,
  promptVersions,
  prompts,
  usageQuotas,
  specificationDispatches,
  usageRecords,
} from '@/infrastructure/db/schema';
import { AppError } from '@/shared/errors/app-error';
import { assertPhaseDispatch } from '@/modules/context-workflow/application/phase-artifact-service';
import { DrizzleWorkflowRepository } from '@/modules/context-workflow/infrastructure/drizzle-workflow-repository';
import { describeExecutionError, missingExecutionResource } from '../application/execution-errors';
import {
  checkExecutionQuota,
  quotaWindows,
  reconcileExecutionTokens,
} from '../application/usage-quota-service';
import type {
  ExecutionDetail,
  ExecutionListQuery,
  ExecutionModel,
  ExecutionSummary,
  QuotaSnapshot,
  UsageHistoryQuery,
} from '../domain/execution-contract';
import type { ExecutionOutcome, ExecutionStart, ExecutionStore } from '../domain/execution-store';
import { MODEL_CATALOG, resolveEffectiveCapabilities } from '../domain/model-catalog';
import type { AIProviderSlug, NormalizedAIUsage } from '../domain/provider-port';
import { getProviderEntry } from '../domain/provider-registry';
import { isProviderConfigured } from './provider-factory';
import { ExecutionStatusSchema } from '../domain/execution-contract';

const LEASE_MS = 75_000;
const active = ['pending', 'running'];

const summaryFields = {
  executionId: promptExecutions.id,
  promptId: prompts.id,
  promptTitle: prompts.title,
  promptVersionId: promptVersions.id,
  versionNumber: promptVersions.versionNumber,
  provider: aiProviders.slug,
  modelId: aiModels.modelSlug,
  responseModelId: promptExecutions.responseModelId,
  status: promptExecutions.status,
  createdAt: promptExecutions.createdAt,
  completedAt: promptExecutions.completedAt,
  latencyMs: promptExecutions.latencyMs,
  cancelRequestedAt: promptExecutions.cancelRequestedAt,
  errorCode: promptExecutions.errorCode,
  usage: sql<NormalizedAIUsage | null>`(
    select u.usage_metadata from usage_records u
    where u.execution_id = "prompt_executions"."id" and u.user_id = "prompt_executions"."user_id"
      and u.operation_type = 'prompt_execution'
    order by u.created_at desc, u.id desc limit 1
  )`,
  phasePromptId: phasePrompts.id,
  projectId: phasePrompts.projectId,
  phaseId: phasePrompts.phaseId,
  contextSnapshotId: phasePrompts.contextSnapshotId,
};

function selectExecutions(db: Database, includeOutput = false) {
  return db
    .select({
      ...summaryFields,
      outputText: includeOutput
        ? sql<string | null>`${promptExecutions.outputText}`
        : sql<string | null>`null::text`,
      finishReason: promptExecutions.finishReason,
    })
    .from(promptExecutions)
    .innerJoin(promptVersions, eq(promptVersions.id, promptExecutions.promptVersionId))
    .leftJoin(phasePrompts, eq(phasePrompts.promptVersionId, promptVersions.id))
    .innerJoin(prompts, eq(prompts.id, promptVersions.promptId))
    .innerJoin(aiModels, eq(aiModels.id, promptExecutions.aiModelId))
    .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId));
}

type SummaryRow = Awaited<ReturnType<typeof selectExecutions>>[number];

function summarize(row: SummaryRow): ExecutionSummary {
  return {
    executionId: row.executionId,
    promptId: row.promptId,
    promptTitle: row.promptTitle,
    promptVersionId: row.promptVersionId,
    versionNumber: row.versionNumber,
    provider: row.provider as AIProviderSlug,
    modelId: row.modelId,
    responseModelId: row.responseModelId,
    status: ExecutionStatusSchema.parse(row.status),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    latencyMs: row.latencyMs,
    cancelRequested: row.cancelRequestedAt !== null,
    error: row.errorCode ? describeExecutionError(row.errorCode) : null,
    usage: row.usage,
    ...(row.phasePromptId && row.projectId && row.phaseId && row.contextSnapshotId
      ? {
          phaseContext: {
            phasePromptId: row.phasePromptId,
            projectId: row.projectId,
            phaseId: row.phaseId,
            contextSnapshotId: row.contextSnapshotId,
          },
        }
      : {}),
  };
}

function ownedExecution(ownerId: string, executionId: string) {
  return and(eq(promptExecutions.id, executionId), eq(promptExecutions.userId, ownerId));
}

function historyOwner(ownerId: string) {
  return and(eq(promptExecutions.userId, ownerId), eq(prompts.userId, ownerId));
}

async function readDuplicate(
  db: Pick<Database, 'select'>,
  ownerId: string,
  key: string,
  fingerprint: string,
) {
  const [existing] = await db
    .select({
      executionId: promptExecutions.id,
      fingerprint: promptExecutions.requestFingerprint,
    })
    .from(promptExecutions)
    .where(and(eq(promptExecutions.userId, ownerId), eq(promptExecutions.idempotencyKey, key)))
    .limit(1);
  if (existing && existing.fingerprint !== fingerprint) {
    throw new AppError({
      code: 'CONFLICT_STATE',
      statusCode: 409,
      message: 'Idempotency-Key đã được dùng với dữ liệu khác. Hãy tạo lượt chạy mới.',
    });
  }
  return existing?.executionId ?? null;
}

export async function quotaSnapshot(
  db: Pick<Database, 'select'>,
  ownerId: string,
  limits: { dailyRequestLimit: number; monthlyTokenLimit: number },
  now: Date,
): Promise<QuotaSnapshot> {
  const windows = quotaWindows(now);
  const [usage] = await db
    .select({
      daily:
        sql<number>`count(*) filter (where ${promptExecutions.createdAt} >= ${windows.dayStart.toISOString()}::timestamptz)`.mapWith(
          Number,
        ),
      monthly: sql<number>`coalesce(sum(${promptExecutions.quotaTokens}), 0)`.mapWith(Number),
    })
    .from(promptExecutions)
    .where(
      and(
        eq(promptExecutions.userId, ownerId),
        sql`${promptExecutions.createdAt} >= ${windows.monthStart.toISOString()}::timestamptz`,
      ),
    );
  const [specificationUsage] = await db
    .select({
      daily:
        sql<number>`count(*) filter (where ${specificationDispatches.createdAt} >= ${windows.dayStart.toISOString()}::timestamptz)`.mapWith(
          Number,
        ),
      monthly: sql<number>`coalesce(sum(${specificationDispatches.tokens}), 0)`.mapWith(Number),
    })
    .from(specificationDispatches)
    .where(
      and(
        eq(specificationDispatches.actorUserId, ownerId),
        sql`${specificationDispatches.createdAt} >= ${windows.monthStart.toISOString()}::timestamptz`,
      ),
    );
  return {
    dailyRequestLimit: limits.dailyRequestLimit,
    dailyRequestsUsed: (usage?.daily ?? 0) + (specificationUsage?.daily ?? 0),
    dailyResetsAt: windows.dayEnd.toISOString(),
    monthlyTokenLimit: limits.monthlyTokenLimit,
    monthlyTokensAccounted: (usage?.monthly ?? 0) + (specificationUsage?.monthly ?? 0),
    monthlyResetsAt: windows.monthEnd.toISOString(),
  };
}

export class DrizzleExecutionRepository implements ExecutionStore {
  constructor(private readonly db: Database = getDb()) {}

  async getVersion(ownerId: string, promptId: string, version: number) {
    const [row] = await this.db
      .select({
        id: promptVersions.id,
        content: promptVersions.content,
        systemPrompt: promptVersions.systemPrompt,
        variablesSchema: promptVersions.variablesSchema,
        phasePrompt: sql<boolean>`${phasePrompts.id} is not null`,
      })
      .from(promptVersions)
      .innerJoin(prompts, eq(prompts.id, promptVersions.promptId))
      .leftJoin(phasePrompts, eq(phasePrompts.promptVersionId, promptVersions.id))
      .where(
        and(
          eq(prompts.userId, ownerId),
          eq(prompts.id, promptId),
          eq(promptVersions.versionNumber, version),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async findModel(provider: AIProviderSlug, modelId: string) {
    const [row] = await this.db
      .select({
        id: aiModels.id,
        maxContextTokens: aiModels.maxContextTokens,
        supportsStreaming: aiModelCapabilities.supportsStreaming,
      })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .innerJoin(aiModelCapabilities, eq(aiModels.id, aiModelCapabilities.modelId))
      .where(
        and(
          eq(aiProviders.slug, provider),
          eq(aiModels.modelSlug, modelId),
          eq(aiProviders.isEnabled, true),
          eq(aiModels.isEnabled, true),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async listModels(): Promise<ExecutionModel[]> {
    const rows = await this.db
      .select({
        provider: aiProviders.slug,
        modelId: aiModels.modelSlug,
        supportsStreaming: aiModelCapabilities.supportsStreaming,
      })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .innerJoin(aiModelCapabilities, eq(aiModels.id, aiModelCapabilities.modelId))
      .where(and(eq(aiProviders.isEnabled, true), eq(aiModels.isEnabled, true)));
    const dbModels = new Map(rows.map((row) => [row.provider + ':' + row.modelId, row]));
    return MODEL_CATALOG.flatMap((entry) => {
      const { provider, modelId, displayName } = entry;
      const dbModel = dbModels.get(provider + ':' + modelId);
      const capabilities = resolveEffectiveCapabilities(provider, modelId);
      if (!dbModel || !capabilities || !isProviderConfigured(provider)) return [];
      return [
        {
          provider,
          modelId,
          displayName,
          supportsStreaming: dbModel.supportsStreaming && capabilities.supportsStreaming,
          supportsAbortSignal: getProviderEntry(provider).capabilities.supportsAbortSignal,
        },
      ];
    });
  }

  findDuplicate(ownerId: string, key: string, fingerprint: string) {
    return readDuplicate(this.db, ownerId, key, fingerprint);
  }

  async claim(input: ExecutionStart) {
    await this.expire(input.ownerId);
    return this.db.transaction(async (tx) => {
      const existing = await readDuplicate(
        tx,
        input.ownerId,
        input.idempotencyKey,
        input.fingerprint,
      );
      if (existing) return { executionId: existing, created: false, quotaWarning: false };
      await this.assertPhaseExecution(tx, input.ownerId, input.versionId);
      await tx.insert(usageQuotas).values({ userId: input.ownerId }).onConflictDoNothing();
      const [limits] = await tx
        .select()
        .from(usageQuotas)
        .where(eq(usageQuotas.userId, input.ownerId))
        .for('update');
      if (!limits) throw missingExecutionResource();

      const duplicate = await readDuplicate(
        tx,
        input.ownerId,
        input.idempotencyKey,
        input.fingerprint,
      );
      if (duplicate) return { executionId: duplicate, created: false, quotaWarning: false };

      const now = new Date();
      const quota = await quotaSnapshot(tx, input.ownerId, limits, now);
      const quotaWarning = checkExecutionQuota(quota, input.reserveTokens);
      const [created] = await tx
        .insert(promptExecutions)
        .values({
          userId: input.ownerId,
          promptVersionId: input.versionId,
          aiModelId: input.modelId,
          status: 'pending',
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: input.fingerprint,
          quotaTokens: input.reserveTokens,
          createdAt: now,
          leaseExpiresAt: new Date(now.getTime() + LEASE_MS),
        })
        .returning({ executionId: promptExecutions.id });
      if (!created) throw new Error('Execution claim returned no row');
      await tx.insert(executionEvents).values({ ...created, eventType: 'execution_queued' });
      return { ...created, created: true, quotaWarning };
    });
  }

  async start(ownerId: string, executionId: string) {
    return this.db.transaction(async (tx) => {
      const [execution] = await tx
        .select({ versionId: promptExecutions.promptVersionId })
        .from(promptExecutions)
        .where(and(ownedExecution(ownerId, executionId), eq(promptExecutions.status, 'pending')));
      if (!execution) return false;
      try {
        await this.assertPhaseExecution(tx, ownerId, execution.versionId);
      } catch (error) {
        if (!(error instanceof AppError) || ![404, 409].includes(error.statusCode)) throw error;
        const failed = await tx
          .update(promptExecutions)
          .set({
            status: 'failed',
            errorCode: 'PREREQUISITE_NOT_MET',
            quotaTokens: 0,
            completedAt: new Date(),
            leaseExpiresAt: null,
          })
          .where(
            and(
              ownedExecution(ownerId, executionId),
              eq(promptExecutions.status, 'pending'),
              isNull(promptExecutions.cancelRequestedAt),
            ),
          )
          .returning({ id: promptExecutions.id });
        if (failed.length)
          await tx.insert(executionEvents).values({
            executionId,
            eventType: 'execution_failed',
            payload: { errorCode: 'PREREQUISITE_NOT_MET' },
          });
        return false;
      }
      const started = await tx
        .update(promptExecutions)
        .set({
          status: 'running',
          leaseExpiresAt: new Date(Date.now() + LEASE_MS),
        })
        .where(
          and(
            ownedExecution(ownerId, executionId),
            eq(promptExecutions.status, 'pending'),
            isNull(promptExecutions.cancelRequestedAt),
            sql`${promptExecutions.leaseExpiresAt} > now()`,
          ),
        )
        .returning({ executionId: promptExecutions.id });
      if (!started.length) return false;
      await tx.insert(executionEvents).values({ executionId, eventType: 'execution_started' });
      return true;
    });
  }

  private async assertPhaseExecution(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    actorId: string,
    versionId: string,
  ) {
    const [binding] = await tx
      .select({
        id: phasePrompts.id,
        phaseId: phasePrompts.phaseId,
        projectId: phasePrompts.projectId,
        versionId: phasePrompts.promptVersionId,
      })
      .from(promptVersions)
      .innerJoin(phasePrompts, eq(phasePrompts.promptId, promptVersions.promptId))
      .where(eq(promptVersions.id, versionId));
    if (!binding) return;
    if (binding.versionId !== versionId)
      throw new AppError({
        code: 'CONFLICT_STATE',
        statusCode: 409,
        message: 'Phiên bản này không gắn với snapshot của phase. Hãy mở prompt đã tạo từ roadmap.',
      });
    await new DrizzleWorkflowRepository(this.db).withProject(
      { actorId, projectId: binding.projectId },
      false,
      async (session) => assertPhaseDispatch(session, binding.phaseId, binding.id),
      tx,
    );
  }

  async checkpoint(ownerId: string, executionId: string, output?: string) {
    const andRunning = and(
      ownedExecution(ownerId, executionId),
      eq(promptExecutions.status, 'running'),
    );
    const fields = { cancelRequestedAt: promptExecutions.cancelRequestedAt };
    const [row] =
      output === undefined
        ? await this.db.select(fields).from(promptExecutions).where(andRunning)
        : await this.db
            .update(promptExecutions)
            .set({ outputText: output })
            .where(andRunning)
            .returning(fields);
    if (!row) return 'closed' as const;
    return row.cancelRequestedAt ? ('cancel' as const) : ('running' as const);
  }

  async finalize(ownerId: string, executionId: string, result: ExecutionOutcome) {
    await this.db.transaction(async (tx) => {
      await tx
        .select({ userId: usageQuotas.userId })
        .from(usageQuotas)
        .where(eq(usageQuotas.userId, ownerId))
        .for('update');
      const [row] = await tx
        .select()
        .from(promptExecutions)
        .where(ownedExecution(ownerId, executionId))
        .for('update');
      if (!row) throw missingExecutionResource();
      if (row.status !== 'running') return;

      const status = row.cancelRequestedAt ? 'cancelled' : result.status;
      const errorCode = status === 'cancelled' ? null : result.errorCode;
      await tx
        .update(promptExecutions)
        .set({
          status,
          errorCode,
          outputText: result.output || row.outputText,
          quotaTokens: reconcileExecutionTokens(row.quotaTokens, result.usage, true),
          completedAt: new Date(),
          latencyMs: result.latencyMs,
          leaseExpiresAt: null,
          finishReason: result.finishReason,
          responseModelId: result.responseModelId,
        })
        .where(ownedExecution(ownerId, executionId));
      await tx.insert(usageRecords).values({
        userId: ownerId,
        executionId,
        aiModelId: row.aiModelId,
        operationType: 'prompt_execution',
        inputTokens: result.usage?.inputTokens ?? null,
        outputTokens: result.usage?.outputTokens ?? null,
        usageMetadata: result.usage,
      });
      await tx.insert(executionEvents).values({ executionId, eventType: 'execution_' + status });
    });
    return this.getDetail(ownerId, executionId);
  }

  async requestCancel(ownerId: string, executionId: string) {
    await this.db.transaction((tx) => this.markCancellation(tx, ownerId, executionId));
    return this.getDetail(ownerId, executionId);
  }

  async markCancellation(
    tx: Parameters<Parameters<Database['transaction']>[0]>[0],
    ownerId: string,
    executionId: string,
  ) {
    const [row] = await tx
      .select({ status: promptExecutions.status })
      .from(promptExecutions)
      .where(ownedExecution(ownerId, executionId))
      .for('update');
    if (!row) throw missingExecutionResource();
    if (row.status === 'pending') {
      await tx
        .update(promptExecutions)
        .set({
          status: 'cancelled',
          completedAt: new Date(),
          cancelRequestedAt: new Date(),
          quotaTokens: 0,
          leaseExpiresAt: null,
        })
        .where(ownedExecution(ownerId, executionId));
      await tx.insert(executionEvents).values({ executionId, eventType: 'execution_cancelled' });
    } else if (row.status === 'running') {
      await tx
        .update(promptExecutions)
        .set({ cancelRequestedAt: new Date() })
        .where(
          and(ownedExecution(ownerId, executionId), isNull(promptExecutions.cancelRequestedAt)),
        );
    }
    return row.status;
  }

  async getDetail(ownerId: string, executionId: string): Promise<ExecutionDetail> {
    await this.expire(ownerId, executionId);
    const [row] = await selectExecutions(this.db, true)
      .where(and(historyOwner(ownerId), eq(promptExecutions.id, executionId)))
      .limit(1);
    if (!row) throw missingExecutionResource();
    return {
      ...summarize(row),
      outputText: row.outputText,
      partial: row.status !== 'succeeded' && !!row.outputText,
      finishReason: row.finishReason,
      cost: null,
    };
  }

  async list(ownerId: string, query: ExecutionListQuery) {
    await this.expire(ownerId);
    const [cursor] = query.cursor
      ? await this.db
          .select({
            createdAt: sql<string>`${promptExecutions.createdAt}::text`,
            id: promptExecutions.id,
          })
          .from(promptExecutions)
          .where(ownedExecution(ownerId, query.cursor))
      : [];
    if (query.cursor && !cursor) throw missingExecutionResource();

    const rows = await selectExecutions(this.db)
      .where(
        and(
          historyOwner(ownerId),
          query.promptId ? eq(prompts.id, query.promptId) : undefined,
          query.status ? eq(promptExecutions.status, query.status) : undefined,
          cursor
            ? sql`(${promptExecutions.createdAt}, ${promptExecutions.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(desc(promptExecutions.createdAt), desc(promptExecutions.id))
      .limit(query.limit + 1);
    const executions = rows.slice(0, query.limit).map(summarize);
    return {
      executions,
      nextCursor: rows.length > query.limit ? (executions.at(-1)?.executionId ?? null) : null,
    };
  }

  async listUsage(ownerId: string, query: UsageHistoryQuery) {
    const [cursor] = query.cursor
      ? await this.db
          .select({
            id: usageRecords.id,
            createdAt: sql<string>`${usageRecords.createdAt}::text`,
          })
          .from(usageRecords)
          .where(and(eq(usageRecords.id, query.cursor), eq(usageRecords.userId, ownerId)))
      : [];
    if (query.cursor && !cursor) throw missingExecutionResource();
    const rows = await this.db
      .select({
        id: usageRecords.id,
        executionId: usageRecords.executionId,
        createdAt: usageRecords.createdAt,
        operationType: usageRecords.operationType,
        provider: aiProviders.slug,
        modelId: aiModels.modelSlug,
        inputTokens: usageRecords.inputTokens,
        outputTokens: usageRecords.outputTokens,
        usage: usageRecords.usageMetadata,
      })
      .from(usageRecords)
      .innerJoin(aiModels, eq(aiModels.id, usageRecords.aiModelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .where(
        and(
          eq(usageRecords.userId, ownerId),
          query.from ? gte(usageRecords.createdAt, new Date(query.from)) : undefined,
          query.to ? lt(usageRecords.createdAt, new Date(query.to)) : undefined,
          cursor
            ? sql`(${usageRecords.createdAt}, ${usageRecords.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
            : undefined,
        ),
      )
      .orderBy(desc(usageRecords.createdAt), desc(usageRecords.id))
      .limit(query.limit + 1);
    const records = rows.slice(0, query.limit).map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      cost: null,
    }));
    return { records, nextCursor: rows.length > query.limit ? (records.at(-1)?.id ?? null) : null };
  }

  async getQuota(ownerId: string) {
    await this.expire(ownerId);
    const [limits] = await this.db
      .select()
      .from(usageQuotas)
      .where(eq(usageQuotas.userId, ownerId));
    return quotaSnapshot(
      this.db,
      ownerId,
      limits ?? { dailyRequestLimit: 100, monthlyTokenLimit: 500000 },
      new Date(),
    );
  }

  private async expire(ownerId: string, executionId?: string) {
    await this.db.transaction(async (tx) => {
      const rows = await tx
        .update(promptExecutions)
        .set({
          status: sql`case when ${promptExecutions.cancelRequestedAt} is null then 'failed' else 'cancelled' end`,
          errorCode: sql`case when ${promptExecutions.cancelRequestedAt} is null then 'PROVIDER_TIMEOUT' else null end`,
          quotaTokens: sql`case when ${promptExecutions.status} = 'pending' then 0 else ${promptExecutions.quotaTokens} end`,
          completedAt: new Date(),
          leaseExpiresAt: null,
        })
        .where(
          and(
            eq(promptExecutions.userId, ownerId),
            executionId ? eq(promptExecutions.id, executionId) : undefined,
            inArray(promptExecutions.status, active),
            sql`coalesce(${promptExecutions.leaseExpiresAt}, ${promptExecutions.createdAt} + ${LEASE_MS} * interval '1 millisecond') <= now()`,
          ),
        )
        .returning({ executionId: promptExecutions.id, status: promptExecutions.status });
      if (rows.length) {
        await tx.insert(executionEvents).values(
          rows.map((row) => ({
            executionId: row.executionId,
            eventType: 'execution_' + row.status,
          })),
        );
      }
    });
  }
}
