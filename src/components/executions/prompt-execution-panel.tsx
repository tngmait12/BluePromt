'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  getExecutionVariables,
  isActiveExecution,
  type ExecuteInput,
  type ExecutionDetail,
  type ExecutionEvent,
  type ExecutionModel,
} from '@/modules/ai-execution/domain/execution-contract';
import type { NormalizedAIUsage } from '@/modules/ai-execution/domain/provider-port';
import {
  cancelExecution,
  ExecutionRequestError,
  followExecution,
  readExecutionEvents,
  readExecutionResponse,
} from './execution-client';
import { ExecutionUsage } from './execution-usage';

interface VersionOption {
  id: string;
  versionNumber: number;
  content: string;
  variablesSchema: unknown[];
}

interface Attempt {
  key: string;
  input: ExecuteInput;
  executionId?: string;
}

const providers = { openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google Gemini' } as const;

export function PromptExecutionPanel({
  promptId,
  versions,
  initialVersionNumber,
}: {
  promptId: string;
  versions: VersionOption[];
  initialVersionNumber?: number;
}) {
  const [versionNumber, setVersionNumber] = useState(initialVersionNumber);
  const [models, setModels] = useState<ExecutionModel[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [provider, setProvider] = useState<ExecuteInput['provider']>();
  const [modelId, setModelId] = useState('');
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [active, setActive] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [executionId, setExecutionId] = useState<string>();
  const [needsRecovery, setNeedsRecovery] = useState(false);
  const [output, setOutput] = useState('');
  const [usage, setUsage] = useState<NormalizedAIUsage | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [quotaWarning, setQuotaWarning] = useState(false);
  const attempt = useRef<Attempt | null>(null);
  const request = useRef<AbortController | null>(null);

  const version = versions.find((item) => item.versionNumber === versionNumber) ?? versions[0];
  const availableProviders = [...new Set(models.map((model) => model.provider))];
  const selectedProvider = provider ?? availableProviders[0];
  const providerModels = models.filter((model) => model.provider === selectedProvider);
  const model = providerModels.find((item) => item.modelId === modelId) ?? providerModels[0];
  const fields = version ? getExecutionVariables(version.content, version.variablesSchema) : [];

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/ai/models?purpose=execution', { signal: controller.signal })
      .then(readExecutionResponse<{ models: ExecutionModel[] }>)
      .then((result) => {
        setModels(result.models);
        setCatalogError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCatalog(false);
      });
    return () => controller.abort();
  }, [catalogAttempt]);

  useEffect(() => () => request.current?.abort(), []);

  function showDetail(detail: ExecutionDetail) {
    setExecutionId(detail.executionId);
    setOutput(detail.outputText ?? '');
    setUsage(detail.usage);
    setCancelPending(detail.cancelRequested && isActiveExecution(detail.status));
    setError(detail.error?.message ?? '');
    setMessage(
      detail.status === 'succeeded'
        ? 'Đã hoàn thành'
        : detail.status === 'failed'
          ? 'Lượt chạy thất bại'
          : detail.status === 'cancelled'
            ? 'Đã hủy lượt chạy'
            : 'Đang theo dõi lượt chạy…',
    );
  }

  async function connect(run: Attempt) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setActive(true);
    setError('');
    setNeedsRecovery(false);
    setMessage(run.executionId ? 'Đang kết nối lại…' : 'Đang gửi lượt chạy…');
    try {
      if (!run.executionId) {
        const response = await fetch('/api/prompts/' + promptId + '/execute', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': run.key },
          body: JSON.stringify(run.input),
        });
        const headerId = response.headers.get('X-Execution-Id');
        if (headerId) {
          run.executionId = headerId;
          setExecutionId(headerId);
        }
        if (
          !response.ok ||
          !response.headers.get('Content-Type')?.startsWith('text/event-stream') ||
          !response.body
        ) {
          const result = await readExecutionResponse<{ execution: ExecutionDetail }>(response);
          run.executionId = result.execution.executionId;
          showDetail(result.execution);
          if (!isActiveExecution(result.execution.status)) return;
        } else {
          const receive = (event: ExecutionEvent) => {
            if (event.type === 'started') {
              run.executionId = event.executionId;
              setExecutionId(event.executionId);
              setMessage('Đang nhận kết quả…');
            } else if (event.type === 'delta') {
              setOutput((previous) => previous + event.text);
            } else if (event.type === 'metadata' && event.quotaWarning) {
              setQuotaWarning(true);
            } else if (event.type === 'completed') {
              setUsage(event.usage);
              setMessage('Đã hoàn thành');
            } else if (event.type === 'failed') {
              setError(event.error.message);
              setMessage('Lượt chạy thất bại');
            } else if (event.type === 'cancelled') {
              setMessage(
                event.partialSaved ? 'Đã hủy và lưu phần kết quả đã nhận' : 'Đã hủy lượt chạy',
              );
            }
          };
          try {
            await readExecutionEvents(response.body, receive);
          } catch (streamError) {
            if (!run.executionId || controller.signal.aborted) throw streamError;
          }
        }
      }

      if (!run.executionId) throw new Error('Execution id unavailable');
      await followExecution(run.executionId, controller.signal, showDetail);
    } catch (requestError) {
      if (controller.signal.aborted) return;
      if (
        requestError instanceof ExecutionRequestError &&
        (requestError.status < 500 || (requestError.code && requestError.code !== 'INTERNAL_ERROR'))
      ) {
        setError(requestError.message);
        setMessage('Yêu cầu bị từ chối');
      } else {
        setError('Kết nối bị gián đoạn. Kết nối lại để kiểm tra cùng lượt chạy hoặc mở lịch sử.');
        setMessage('Đã mất kết nối');
        setNeedsRecovery(true);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setActive(false);
        setCancelPending(false);
      }
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!version || !model || request.current || needsRecovery) return;
    const run: Attempt = {
      key: crypto.randomUUID(),
      input: {
        versionNumber: version.versionNumber,
        provider: model.provider,
        modelId: model.modelId,
        stream: model.supportsStreaming,
        variables: Object.fromEntries(
          fields.map(
            ({ name }) =>
              [name, Object.hasOwn(variables, name) ? (variables[name] ?? '') : ''] as const,
          ),
        ),
      },
    };
    attempt.current = run;
    setExecutionId(undefined);
    setOutput('');
    setUsage(null);
    setQuotaWarning(false);
    void connect(run);
  }

  async function cancel() {
    if (!executionId) {
      request.current?.abort();
      setMessage('Đã dừng chờ. Mở lịch sử để kiểm tra lượt chạy nếu server đã nhận yêu cầu.');
      setNeedsRecovery(false);
      return;
    }

    setCancelPending(true);
    try {
      const detail = await cancelExecution(executionId);
      if (isActiveExecution(detail.status)) setMessage('Đã gửi yêu cầu hủy…');
      else showDetail(detail);
    } catch {
      setError('Chưa xác nhận được yêu cầu hủy. Hãy thử lại hoặc mở lịch sử.');
      setCancelPending(false);
    }
  }

  if (!version) return null;
  return (
    <section
      className="space-y-4 rounded-lg border bg-card p-4"
      aria-labelledby="prompt-run-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="prompt-run-heading" className="text-sm font-semibold">
          Chạy phiên bản đã lưu
        </h2>
        <Link
          className="text-sm text-primary underline-offset-4 hover:underline"
          href={'/executions?promptId=' + promptId}
        >
          Lịch sử chạy prompt
        </Link>
      </div>
      {loadingCatalog && (
        <p role="status" className="text-sm text-muted-foreground">
          Đang tải model…
        </p>
      )}
      {catalogError && (
        <div className="flex items-center gap-2 text-sm" role="alert">
          Không tải được danh sách model.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoadingCatalog(true);
              setCatalogAttempt((previous) => previous + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      )}
      {!loadingCatalog && !catalogError && !models.length && (
        <p className="text-sm text-muted-foreground">
          Chưa có model sẵn sàng. Hãy liên hệ quản trị để cấu hình provider.
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={active || needsRecovery} className="space-y-3 disabled:opacity-75">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">
              Phiên bản
              <select
                className="rounded-md border bg-background px-2 py-2"
                value={version.versionNumber}
                onChange={(event) => {
                  setVariables({});
                  setVersionNumber(Number(event.target.value));
                }}
              >
                {versions.map((item) => (
                  <option key={item.id} value={item.versionNumber}>
                    v{item.versionNumber}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Provider
              <select
                className="rounded-md border bg-background px-2 py-2"
                value={selectedProvider ?? ''}
                onChange={(event) => {
                  setModelId('');
                  setProvider(event.target.value as ExecuteInput['provider']);
                }}
              >
                {!availableProviders.length && <option value="">Chưa khả dụng</option>}
                {availableProviders.map((slug) => (
                  <option key={slug} value={slug}>
                    {providers[slug]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Model
              <select
                className="rounded-md border bg-background px-2 py-2"
                value={model?.modelId ?? ''}
                onChange={(event) => setModelId(event.target.value)}
              >
                {!providerModels.length && <option value="">Chưa khả dụng</option>}
                {providerModels.map((item) => (
                  <option key={item.modelId} value={item.modelId}>
                    {item.displayName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {fields.map(({ name, description, required }) => (
            <label key={name} className="grid gap-1 text-sm">
              <span>
                {name}
                {required ? ' *' : ''}
              </span>
              {description && <span className="text-xs text-muted-foreground">{description}</span>}
              <textarea
                className="rounded-md border bg-background px-2 py-2"
                required={required}
                maxLength={4000}
                rows={2}
                value={Object.hasOwn(variables, name) ? variables[name] : ''}
                onChange={(event) => setVariables({ ...variables, [name]: event.target.value })}
              />
            </label>
          ))}
          {model && !model.supportsStreaming && (
            <p className="text-xs text-muted-foreground">
              Model trả kết quả một lần sau khi hoàn thành.
            </p>
          )}
          {model && !model.supportsAbortSignal && (
            <p className="text-xs text-muted-foreground">
              Hủy sẽ dừng nhận kết quả. Provider có thể tiếp tục xử lý.
            </p>
          )}
          <Button type="submit" size="sm" disabled={!model}>
            Chạy prompt
          </Button>
        </fieldset>
      </form>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {quotaWarning && (
        <p role="status" className="text-sm text-muted-foreground">
          Lượt chạy này đang dùng gần hết quota.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {active && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cancelPending}
            onClick={() => void cancel()}
          >
            {executionId ? 'Hủy lượt chạy' : 'Dừng chờ'}
          </Button>
        )}
        {needsRecovery && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => attempt.current && void connect(attempt.current)}
          >
            Kết nối lại
          </Button>
        )}
        {executionId && (
          <Link
            className="text-sm text-primary underline-offset-4 hover:underline"
            href={'/executions/' + executionId}
          >
            Xem chi tiết lượt chạy
          </Link>
        )}
      </div>
      {output && (
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-background p-3 text-sm">
          {output}
        </pre>
      )}
      {usage && <ExecutionUsage usage={usage} />}
    </section>
  );
}
