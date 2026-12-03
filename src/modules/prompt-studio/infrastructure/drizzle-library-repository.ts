import 'server-only';
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '@/infrastructure/db/client';
import {
  phasePrompts,
  projects,
  prompts,
  promptTags,
  promptVersions,
  tags,
} from '@/infrastructure/db/schema';
import { assertResourceOwnership } from '@/modules/identity/application/auth-guards';
import { AppError } from '@/shared/errors/app-error';
import type { LibraryQuery } from '../domain/lifecycle-schemas';
import { extractTemplateVariables, type PromptVariable } from '../domain/schemas';

export interface LibraryPromptItem {
  id: string;
  title: string;
  description: string | null;
  taskType: string;
  latestVersionNumber: number;
  isFavorite: boolean;
  archivedAt: string | null;
  tags: string[];
  updatedAt: string;
}

export interface PromptVersionItem {
  id: string;
  promptId: string;
  versionNumber: number;
  content: string;
  variablesSchema: PromptVariable[];
  evaluationScore: string | null;
  sourceType: string;
  changeSummary: string | null;
  createdAt: string;
}

export interface PromptDetailWithVersions {
  prompt: LibraryPromptItem;
  versions: PromptVersionItem[];
  phaseOrigin?: {
    projectId: string;
    phaseId: string;
    promptVersionId: string;
    projectArchived: boolean;
  };
}

export class DrizzleLibraryRepository {
  public async listPrompts(
    actorUserId: string,
    query: LibraryQuery,
  ): Promise<{ items: LibraryPromptItem[]; hasMore: boolean }> {
    const db = getDb();
    const conditions = [eq(prompts.userId, actorUserId)];

    if (query.archived) {
      conditions.push(isNotNull(prompts.archivedAt));
    } else {
      conditions.push(isNull(prompts.archivedAt));
    }

    if (query.taskType) {
      conditions.push(eq(prompts.taskType, query.taskType));
    }

    if (query.favoriteOnly) {
      conditions.push(eq(prompts.isFavorite, true));
    }

    if (query.search) {
      const pattern = `%${query.search}%`;
      const searchCond = or(ilike(prompts.title, pattern), ilike(prompts.description, pattern));
      if (searchCond) conditions.push(searchCond);
    }

    if (query.tag) {
      const normalizedTag = query.tag.trim().toLowerCase();
      const matchingTagRows = await db
        .select({ promptId: promptTags.promptId })
        .from(promptTags)
        .innerJoin(tags, eq(promptTags.tagId, tags.id))
        .where(and(eq(tags.userId, actorUserId), sql`lower(${tags.name}) = ${normalizedTag}`));

      const matchingIds = matchingTagRows.map((r) => r.promptId);
      if (matchingIds.length === 0) {
        return { items: [], hasMore: false };
      }
      conditions.push(inArray(prompts.id, matchingIds));
    }

    const orderColumn = query.sortBy === 'title' ? prompts.title : prompts.updatedAt;
    const orderExpr = query.sortOrder === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const rows = await db
      .select()
      .from(prompts)
      .where(and(...conditions))
      .orderBy(orderExpr)
      .limit(query.limit + 1)
      .offset(query.offset);

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;

    const promptIds = pageRows.map((r) => r.id);
    const tagMap = new Map<string, string[]>();

    if (promptIds.length > 0) {
      const tagRows = await db
        .select({ promptId: promptTags.promptId, name: tags.name })
        .from(promptTags)
        .innerJoin(tags, eq(promptTags.tagId, tags.id))
        .where(and(inArray(promptTags.promptId, promptIds), eq(tags.userId, actorUserId)));

      for (const row of tagRows) {
        const list = tagMap.get(row.promptId) ?? [];
        list.push(row.name);
        tagMap.set(row.promptId, list);
      }
    }

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        taskType: row.taskType,
        latestVersionNumber: row.latestVersionNumber,
        isFavorite: row.isFavorite,
        archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
        tags: tagMap.get(row.id) ?? [],
        updatedAt: row.updatedAt.toISOString(),
      })),
      hasMore,
    };
  }

  public async getPromptWithVersions(
    actorUserId: string,
    promptId: string,
  ): Promise<PromptDetailWithVersions> {
    const db = getDb();
    const [prompt] = await db.select().from(prompts).where(eq(prompts.id, promptId)).limit(1);

    if (!prompt) {
      throw new AppError({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Prompt not found.',
        statusCode: 404,
      });
    }

    assertResourceOwnership(actorUserId, prompt.userId);

    const [phaseOrigin] = await db
      .select({
        projectId: phasePrompts.projectId,
        phaseId: phasePrompts.phaseId,
        promptVersionId: phasePrompts.promptVersionId,
        projectArchived: sql<boolean>`${projects.status} = 'archived'`,
      })
      .from(phasePrompts)
      .innerJoin(projects, eq(projects.id, phasePrompts.projectId))
      .where(eq(phasePrompts.promptId, promptId));

    const versions = await db
      .select()
      .from(promptVersions)
      .where(eq(promptVersions.promptId, prompt.id))
      .orderBy(desc(promptVersions.versionNumber));

    const tagRows = await db
      .select({ name: tags.name })
      .from(promptTags)
      .innerJoin(tags, eq(promptTags.tagId, tags.id))
      .where(and(eq(promptTags.promptId, prompt.id), eq(tags.userId, actorUserId)));

    return {
      ...(phaseOrigin ? { phaseOrigin } : {}),
      prompt: {
        id: prompt.id,
        title: prompt.title,
        description: prompt.description,
        taskType: prompt.taskType,
        latestVersionNumber: prompt.latestVersionNumber,
        isFavorite: prompt.isFavorite,
        archivedAt: prompt.archivedAt ? prompt.archivedAt.toISOString() : null,
        tags: tagRows.map((t) => t.name),
        updatedAt: prompt.updatedAt.toISOString(),
      },
      versions: versions.map((v) => ({
        id: v.id,
        promptId: v.promptId,
        versionNumber: v.versionNumber,
        content: v.content,
        variablesSchema: (v.variablesSchema ?? []) as PromptVariable[],
        evaluationScore: v.evaluationScore,
        sourceType: v.sourceType,
        changeSummary: v.changeSummary,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  }

  public async createVersion(
    actorUserId: string,
    promptId: string,
    input: {
      content: string;
      variablesSchema?: PromptVariable[];
      changeSummary: string;
      sourceType: 'manual' | 'generated' | 'restored' | 'workspace';
    },
  ): Promise<PromptVersionItem> {
    const db = getDb();

    return db.transaction(async (tx) => {
      const [prompt] = await tx.select().from(prompts).where(eq(prompts.id, promptId)).limit(1);
      if (!prompt) {
        throw new AppError({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Prompt not found.',
          statusCode: 404,
        });
      }

      assertResourceOwnership(actorUserId, prompt.userId);

      const [phaseOrigin] = await tx
        .select({ id: phasePrompts.id })
        .from(phasePrompts)
        .where(eq(phasePrompts.promptId, promptId));
      if (phaseOrigin)
        throw new AppError({
          code: 'CONFLICT_STATE',
          statusCode: 409,
          message:
            'Hãy tạo phiên bản phase prompt mới từ Roadmap hoặc chỉnh sửa bản nháp trong Studio.',
        });

      const nextVersion = prompt.latestVersionNumber + 1;
      const derivedVars =
        input.variablesSchema ??
        extractTemplateVariables(input.content).map((name) => ({
          name,
          description: `Value for ${name}`,
          required: true,
        }));

      await tx
        .update(prompts)
        .set({ latestVersionNumber: nextVersion, updatedAt: new Date() })
        .where(eq(prompts.id, promptId));

      const [created] = await tx
        .insert(promptVersions)
        .values({
          promptId,
          versionNumber: nextVersion,
          content: input.content,
          variablesSchema: derivedVars,
          sourceType: input.sourceType,
          changeSummary: input.changeSummary,
        })
        .returning();

      if (!created) {
        throw new AppError({
          code: 'INTERNAL_ERROR',
          message: 'Failed to create prompt version.',
          statusCode: 500,
        });
      }

      return {
        id: created.id,
        promptId: created.promptId,
        versionNumber: created.versionNumber,
        content: created.content,
        variablesSchema: (created.variablesSchema ?? []) as PromptVariable[],
        evaluationScore: created.evaluationScore,
        sourceType: created.sourceType,
        changeSummary: created.changeSummary,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  public async restoreVersion(
    actorUserId: string,
    promptId: string,
    targetVersionNumber: number,
  ): Promise<PromptVersionItem> {
    const detail = await this.getPromptWithVersions(actorUserId, promptId);
    const target = detail.versions.find((v) => v.versionNumber === targetVersionNumber);

    if (!target) {
      throw new AppError({
        code: 'RESOURCE_NOT_FOUND',
        message: `Version v${targetVersionNumber} not found.`,
        statusCode: 404,
      });
    }

    return this.createVersion(actorUserId, promptId, {
      content: target.content,
      variablesSchema: target.variablesSchema,
      changeSummary: `Restored from v${targetVersionNumber}`,
      sourceType: 'restored',
    });
  }

  public async updatePromptMeta(
    actorUserId: string,
    promptId: string,
    input: { isFavorite?: boolean; archived?: boolean; tags?: string[] },
  ): Promise<LibraryPromptItem> {
    const db = getDb();

    await db.transaction(async (tx) => {
      const [prompt] = await tx.select().from(prompts).where(eq(prompts.id, promptId)).limit(1);
      if (!prompt) {
        throw new AppError({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Prompt not found.',
          statusCode: 404,
        });
      }

      assertResourceOwnership(actorUserId, prompt.userId);

      if (input.isFavorite !== undefined || input.archived !== undefined) {
        await tx
          .update(prompts)
          .set({
            ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
            ...(input.archived !== undefined
              ? { archivedAt: input.archived ? new Date() : null }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(prompts.id, promptId));
      }

      if (input.tags !== undefined) {
        await tx.delete(promptTags).where(eq(promptTags.promptId, promptId));

        const uniqueNames = Array.from(
          new Set(input.tags.map((t) => t.trim()).filter((t) => t.length > 0)),
        );

        for (const tagName of uniqueNames) {
          const [existingTag] = await tx
            .select()
            .from(tags)
            .where(
              and(
                eq(tags.userId, actorUserId),
                sql`lower(${tags.name}) = ${tagName.toLowerCase()}`,
              ),
            )
            .limit(1);

          let tagId = existingTag?.id;
          if (!tagId) {
            const [insertedTag] = await tx
              .insert(tags)
              .values({ userId: actorUserId, name: tagName })
              .returning();
            tagId = insertedTag?.id;
          }

          if (tagId) {
            await tx.insert(promptTags).values({ promptId, tagId }).onConflictDoNothing();
          }
        }
      }
    });

    const refreshed = await this.getPromptWithVersions(actorUserId, promptId);
    return refreshed.prompt;
  }
}
