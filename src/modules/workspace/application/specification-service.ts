import { randomUUID } from 'node:crypto';
import { z } from 'zod/v4';
import { AppError } from '@/shared/errors/app-error';
import { buildIsolatedUserPayload } from '@/modules/ai-execution/domain/task-registry';
import type { AIProviderPort } from '@/modules/ai-execution/domain/provider-port';
import { classifyProviderError } from '@/modules/ai-execution/infrastructure/error-classifier';
import {
  digest,
  findSpecificationTemplate,
  nextReviewStatus,
  getSpecificationTemplate,
  specificationProviderOutput,
  specificationPayload,
  type DocumentType,
  type SpecificationSection,
  type SpecificationTemplate,
} from '../domain/specification-contract';
import {
  assembleSpecification,
  blockRefs,
  preflight,
  renderSpecification,
  sectionSources,
  validBlocker,
  validSection,
  type SpecificationContext,
} from '../domain/specification-content';
import { workspaceConflict, workspaceNotFound } from '../domain/workspace-contract';
import type {
  DocumentTarget,
  DrizzleSpecificationRepository,
  SpecificationActor,
  WriteVersion,
} from '../infrastructure/drizzle-specification-repository';

type Locale = 'vi' | 'en';
type Command =
  | { action: 'generate'; target: DocumentTarget | null; docType: DocumentType; locale: Locale }
  | { action: 'regenerate_section'; target: DocumentTarget; sectionKey: string }
  | { action: 'edit'; target: DocumentTarget; section: SpecificationSection }
  | { action: 'review'; target: DocumentTarget }
  | { action: 'approve'; target: DocumentTarget };

const providerName = 'google' as const;
const modelId = 'gemini-3.5-flash-lite';

function invalidOutput() {
  return new AppError({
    code: 'INVALID_AI_STRUCTURED_OUTPUT',
    statusCode: 502,
    message: 'Kết quả sinh tài liệu không hợp lệ.',
  });
}

export class SpecificationService {
  constructor(
    private readonly repository: DrizzleSpecificationRepository,
    private readonly provider: AIProviderPort,
  ) {}

  private async generate(
    template: SpecificationTemplate,
    locale: Locale,
    context: SpecificationContext,
    configs: SpecificationTemplate['sections'],
    actor: SpecificationActor,
    claim: Parameters<DrizzleSpecificationRepository['reserveDispatch']>[1],
    signal?: AbortSignal,
  ) {
    const blockers = configs.flatMap((config) => preflight(config, context, locale));
    if (blockers.length) return { blockers };
    const capabilities = this.provider.discoverCapabilities(providerName, modelId);
    if (!capabilities?.supportsStructuredOutput) {
      throw new AppError({
        code: 'MODEL_CAPABILITY_MISMATCH',
        statusCode: 422,
        message: 'Model không hỗ trợ kết quả có cấu trúc.',
      });
    }
    const userContent = buildIsolatedUserPayload({
      locale,
      docType: template.docType,
      taskId: template.taskId,
      sections: configs.map((config) => ({ ...config, sources: sectionSources(config, context) })),
    });
    const maxOutputTokens = Math.min(8192, capabilities.maxOutputTokens);
    const systemInstruction = template.settings.instruction.join('\n');
    const reservation =
      Buffer.byteLength(userContent + systemInstruction, 'utf8') + maxOutputTokens;
    if (reservation > capabilities.maxContextTokens) {
      return {
        blockers: configs.map((config) => ({
          sectionKey: config.key,
          inputKey: 'context_budget',
          reason: 'missing_input',
          question:
            locale === 'vi'
              ? 'Bạn có thể rút gọn nguồn dữ liệu cho mục này?'
              : 'Can you shorten the sources for this section?',
          refs: [],
        })),
      };
    }
    const generationMeta = { taskId: template.taskId, provider: providerName, modelId };
    for (let attempt = 0; attempt < 2; attempt++) {
      signal?.throwIfAborted();
      const requestId = randomUUID();
      await this.repository.reserveDispatch(actor, claim, requestId, reservation);
      try {
        const result = await this.provider.generateStructured({
          requestId,
          provider: providerName,
          modelId,
          systemInstruction,
          userContent,
          outputSchema: specificationProviderOutput,
          maxOutputTokens,
          temperature: 0.2,
          maxRetries: 0,
          timeoutMs: 45_000,
          abortSignal: signal,
        });
        await this.repository.reconcileDispatch(requestId, reservation, result.usage, actor);
        const { result: output } = specificationProviderOutput.parse(result.data);
        if (output.outcome === 'blocked') {
          if (
            output.blockers.every((blocker) =>
              configs.some(
                (config) =>
                  config.key === blocker.sectionKey && validBlocker(blocker, config, context),
              ),
            )
          )
            return { blockers: output.blockers };
        } else if (
          output.sections.length === configs.length &&
          configs.every((config) => {
            const matches = output.sections.filter((section) => section.key === config.key);
            return matches.length === 1 && validSection(matches[0]!, config, context);
          })
        ) {
          return { sections: output.sections, generationMeta };
        }
        throw invalidOutput();
      } catch (error) {
        const normalized = classifyProviderError(error, providerName);
        const failure =
          error instanceof z.ZodError
            ? invalidOutput()
            : error instanceof AppError
              ? error
              : new AppError({
                  code:
                    normalized.code === 'UNKNOWN_PROVIDER_ERROR'
                      ? 'PROVIDER_UNAVAILABLE'
                      : normalized.code,
                  statusCode: normalized.httpStatus,
                  message: normalized.userMessage,
                  retryable: normalized.retryable,
                  cause: error,
                });
        if (
          signal?.aborted ||
          attempt === 1 ||
          (!failure.retryable && failure.code !== 'INVALID_AI_STRUCTURED_OUTPUT')
        )
          throw failure;
      }
    }
    throw invalidOutput();
  }

  async execute(
    actor: SpecificationActor,
    command: Command,
    idempotencyKey: string,
    signal?: AbortSignal,
  ) {
    const operation = await this.repository.claim(
      actor,
      command.action,
      idempotencyKey,
      digest(command),
    );
    if (!operation.claim) return operation.result;
    const { claim } = operation;
    try {
      const { header, head, context } = await this.repository.read(actor, command.target);
      const finish = (result: Parameters<DrizzleSpecificationRepository['complete']>[4]) =>
        this.repository.complete(actor, claim, command.target, context.contextDigest, result);
      const oldPayload = head?.payload ? specificationPayload.parse(head.payload) : null;
      const docType = command.action === 'generate' ? command.docType : oldPayload?.docType;
      if (!docType) return workspaceConflict('Hãy sinh lại toàn bộ tài liệu để thiết lập nguồn.');
      if (header && header.docType !== docType)
        return workspaceConflict('Loại tài liệu không khớp.');
      const template =
        command.action === 'generate'
          ? getSpecificationTemplate(docType)
          : findSpecificationTemplate(
              docType,
              oldPayload!.templateVersion,
              oldPayload!.configDigest,
            );
      if (!template) return workspaceConflict('Không tìm thấy bộ template của phiên bản này.');
      const locale = command.action === 'generate' ? command.locale : oldPayload!.locale;
      const save = (version: WriteVersion) =>
        finish({ docType, title: template.title[locale], version });
      if (command.action === 'review' || command.action === 'approve') {
        const nextStatus = head && nextReviewStatus(head.reviewStatus, command.action);
        if (!head || !nextStatus || oldPayload?.contextDigest !== context.contextDigest) {
          return workspaceConflict('Trạng thái duyệt hoặc ngữ cảnh dự án đã thay đổi.');
        }
        return await save({
          operation: command.action,
          reviewStatus: nextStatus,
          contentMd: head.contentMd,
          payload: oldPayload,
          generationMeta: null,
        });
      }
      let generated: SpecificationSection[];
      let generationMeta: WriteVersion['generationMeta'] = null;
      if (command.action === 'edit') {
        if (oldPayload!.contextDigest !== context.contextDigest)
          return workspaceConflict('Hãy sinh lại từ ngữ cảnh mới trước khi sửa.');
        const config =
          template.sections.find(({ key }) => key === command.section.key) ?? workspaceNotFound();
        if (!validSection(command.section, config, context)) {
          throw new AppError({
            code: 'VALIDATION_ERROR',
            statusCode: 400,
            message: 'Nội dung section hoặc nguồn không hợp lệ.',
          });
        }
        generated = [command.section];
      } else {
        const configs =
          command.action === 'generate'
            ? template.sections
            : [
                template.sections.find(({ key }) => key === command.sectionKey) ??
                  workspaceNotFound(),
              ];
        const result = await this.generate(
          template,
          locale,
          context,
          configs,
          actor,
          claim,
          signal,
        );
        if ('blockers' in result) return await finish({ blockers: result.blockers! });
        generated = result.sections;
        generationMeta = result.generationMeta;
      }

      const changed = new Set(generated.map(({ key }) => key));
      const retained =
        command.action === 'generate'
          ? []
          : oldPayload!.sections.filter(({ key }) => !changed.has(key));
      const currentSources = new Map(context.sources.map((source) => [source.ref, source]));
      const previousSources = new Map(oldPayload?.sources.map((source) => [source.ref, source]));
      const staleSections = retained.filter((section) => {
        const config = template.sections.find(({ key }) => key === section.key);
        return (
          !config ||
          preflight(config, context, locale).length ||
          !validSection(section, config, context) ||
          section.blocks
            .flatMap(blockRefs)
            .some(
              (ref) =>
                digest(currentSources.get(ref) ?? null) !==
                digest(previousSources.get(ref) ?? null),
            )
        );
      });
      if (staleSections.length) {
        throw new AppError({
          code: 'CONFLICT_STATE',
          statusCode: 409,
          message: 'Các mục khác cũng cần sinh lại.',
          details: staleSections.map(({ key }) => ({ field: key, issue: 'context_changed' })),
        });
      }
      const payload = assembleSpecification(template, locale, context, [...retained, ...generated]);
      return await save({
        operation: command.action,
        reviewStatus: 'draft',
        payload,
        contentMd: renderSpecification(template, payload),
        generationMeta,
      });
    } catch (error) {
      await this.repository.release(claim).catch(() => undefined);
      throw error;
    }
  }
}
