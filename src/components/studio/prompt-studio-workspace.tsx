'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  extractTemplateVariables,
  formatPromptExport,
  type GenerateFinalPromptOutput,
  type PromptAnalysisOutput,
} from '@/modules/prompt-studio/domain/schemas';
import { cn } from '@/shared/utils/cn';

type MobileTab = 'input' | 'analysis' | 'result';

interface StudioProps {
  initialMode: 'general' | 'technical';
  initialLanguage: 'vi' | 'en';
  initialDraft?: { title: string; content: string };
}

interface ApiErrorState {
  message: string;
  retryable: boolean;
  lastAction: 'analyze' | 'generate' | 'save';
}

export function PromptStudioWorkspace({ initialMode, initialLanguage, initialDraft }: StudioProps) {
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialDraft ? 'result' : 'input');
  const [rawInput, setRawInput] = useState('');
  const [mode, setMode] = useState<'general' | 'technical'>(initialMode);
  const [outputLanguage, setOutputLanguage] = useState<'vi' | 'en'>(initialLanguage);
  const [detailLevel, setDetailLevel] = useState<'concise' | 'standard' | 'detailed'>('standard');
  const [taskType, setTaskType] = useState<
    'general' | 'writing' | 'coding' | 'analysis' | 'extraction' | 'planning'
  >('general');
  const [provider, setProvider] = useState<'google' | 'openai' | 'anthropic'>('google');

  const [analysis, setAnalysis] = useState<PromptAnalysisOutput | null>(null);
  const [confirmedAssumptions, setConfirmedAssumptions] = useState<Record<number, boolean>>({});
  const [taskMeta, setTaskMeta] = useState<{ taskId: string; templateVersion: string } | null>(
    null,
  );
  const [generated, setGenerated] = useState<GenerateFinalPromptOutput | null>(null);
  const [editedFinalPrompt, setEditedFinalPrompt] = useState(initialDraft?.content ?? '');
  const [editedSystemPrompt, setEditedSystemPrompt] = useState('');

  const [savedPromptId, setSavedPromptId] = useState<string | undefined>(undefined);
  const [savedVersionNumber, setSavedVersionNumber] = useState<number | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [providerError, setProviderError] = useState<ApiErrorState | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleAnalyze() {
    setValidationError(null);
    setProviderError(null);

    if (rawInput.trim().length < 5) {
      setValidationError('Vui lòng nhập yêu cầu tối thiểu 5 ký tự để phân tích.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/studio/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput,
          mode,
          outputLanguage,
          detailLevel,
          taskType,
          ...(mode === 'technical' ? { provider } : {}),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setProviderError({
          message: json?.error?.message ?? 'Không thể phân tích yêu cầu.',
          retryable: Boolean(json?.error?.retryable ?? true),
          lastAction: 'analyze',
        });
        return;
      }

      setAnalysis(json.data.analysis);
      setTaskMeta({
        taskId: json.data.metadata.taskId,
        templateVersion: json.data.metadata.templateVersion,
      });
      setConfirmedAssumptions({});
      setMobileTab('analysis');
      toast.success('Đã hoàn tất phân tích cấu trúc.');
    } catch {
      setProviderError({
        message: 'Lỗi kết nối khi phân tích yêu cầu.',
        retryable: true,
        lastAction: 'analyze',
      });
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleGenerateFinalPrompt() {
    if (!analysis) return;
    setValidationError(null);
    setProviderError(null);
    setIsGenerating(true);

    try {
      const res = await fetch('/api/studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: analysis.title,
          taskType: analysis.taskType,
          mode,
          outputLanguage,
          detailLevel,
          objective: analysis.objective,
          context: analysis.context,
          input: analysis.input,
          task: analysis.task,
          constraints: analysis.constraints,
          expectedOutput: analysis.expectedOutput,
          assumptions: analysis.assumptions.map((item, idx) => ({
            statement: item.statement,
            confirmed: Boolean(confirmedAssumptions[idx]),
          })),
          variables: analysis.variables,
          ...(mode === 'technical' ? { provider } : {}),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setProviderError({
          message: json?.error?.message ?? 'Không thể tạo final prompt.',
          retryable: Boolean(json?.error?.retryable ?? true),
          lastAction: 'generate',
        });
        return;
      }

      const out: GenerateFinalPromptOutput = json.data.generated;
      setGenerated(out);
      setEditedFinalPrompt(out.finalPrompt);
      setEditedSystemPrompt(out.systemPrompt ?? '');
      setTaskMeta({
        taskId: json.data.metadata.taskId,
        templateVersion: json.data.metadata.templateVersion,
      });
      setMobileTab('result');
      toast.success('Đã tạo final prompt có cấu trúc.');
    } catch {
      setProviderError({
        message: 'Lỗi kết nối khi tạo final prompt.',
        retryable: true,
        lastAction: 'generate',
      });
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSaveVersion() {
    if ((!analysis && !initialDraft) || !editedFinalPrompt.trim()) return;
    setProviderError(null);
    setIsSaving(true);

    try {
      const res = await fetch('/api/studio/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptId: savedPromptId,
          title: analysis?.title ?? initialDraft!.title.slice(0, 120),
          taskType: analysis?.taskType ?? 'general',
          content: editedFinalPrompt,
          systemPrompt: mode === 'technical' && editedSystemPrompt ? editedSystemPrompt : null,
          variablesSchema:
            generated?.variables ??
            analysis?.variables ??
            detectedVariables.map((name) => ({ name, description: name, required: true })),
          analysisResult: analysis,
          changeSummary: taskMeta
            ? `Generated via ${taskMeta.taskId}@${taskMeta.templateVersion}`
            : 'Saved from Prompt Studio',
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setProviderError({
          message: json?.error?.message ?? 'Không thể lưu phiên bản prompt.',
          retryable: false,
          lastAction: 'save',
        });
        return;
      }

      setSavedPromptId(json.data.promptId);
      setSavedVersionNumber(json.data.versionNumber);
      toast.success(`Đã lưu phiên bản v${json.data.versionNumber}.`);
    } catch {
      setProviderError({
        message: 'Lỗi kết nối khi lưu phiên bản.',
        retryable: true,
        lastAction: 'save',
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCopy() {
    if (!editedFinalPrompt) return;
    await navigator.clipboard.writeText(editedFinalPrompt);
    setCopied(true);
    toast.success('Đã sao chép prompt vào clipboard.');
    setTimeout(() => setCopied(false), 1500);
  }

  function handleExport(format: 'markdown' | 'json') {
    if ((!analysis && !initialDraft) || !editedFinalPrompt) return;
    const title = analysis?.title ?? initialDraft!.title;
    const text = formatPromptExport(format, {
      title,
      taskType: analysis?.taskType ?? 'general',
      outputLanguage,
      systemPrompt: mode === 'technical' && editedSystemPrompt ? editedSystemPrompt : null,
      finalPrompt: editedFinalPrompt,
      variables: generated?.variables ?? analysis?.variables ?? [],
      taskTemplateVersion: taskMeta ? `${taskMeta.taskId}@${taskMeta.templateVersion}` : undefined,
    });
    const blob = new Blob([text], {
      type: format === 'json' ? 'application/json' : 'text/markdown',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${title.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'prompt'}.${format === 'json' ? 'json' : 'md'}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const detectedVariables = extractTemplateVariables(editedFinalPrompt);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Prompt Studio</h1>
          <p className="text-xs text-muted-foreground">
            Phân tích cấu trúc, minh bạch giả định và tạo prompt sẵn sàng thực thi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {taskMeta && (
            <Badge variant="outline">
              {taskMeta.taskId}@{taskMeta.templateVersion}
            </Badge>
          )}
          {savedVersionNumber !== null && (
            <Badge variant="confirmed">Saved v{savedVersionNumber}</Badge>
          )}
        </div>
      </div>

      {/* Mobile Tabs (never force 3-column on small screens) */}
      <div
        role="tablist"
        aria-label="Các bước Prompt Studio"
        className="grid grid-cols-3 gap-1 rounded-md border bg-muted p-1 lg:hidden"
      >
        {(
          [
            { id: 'input', label: '1. Nhập liệu' },
            { id: 'analysis', label: '2. Phân tích' },
            { id: 'result', label: '3. Kết quả' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab.id}
            onClick={() => setMobileTab(tab.id)}
            className={cn(
              'rounded-sm px-2 py-1.5 text-xs font-medium',
              mobileTab === tab.id
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Validation or Provider Error Banner with Retry */}
      {(validationError || providerError) && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-lg border border-status-error/30 bg-status-error/5 p-3 text-sm sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-error" aria-hidden="true" />
            <span>{validationError || providerError?.message}</span>
          </div>
          {providerError?.retryable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (providerError.lastAction === 'analyze') void handleAnalyze();
                else if (providerError.lastAction === 'generate') void handleGenerateFinalPrompt();
                else void handleSaveVersion();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Thử lại
            </Button>
          )}
        </div>
      )}

      {/* 3-Pane Desktop Grid / Tabbed Mobile */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Pane 1: Input & Options */}
        <section
          aria-label="Nhập yêu cầu tự nhiên"
          className={cn(
            'space-y-4 rounded-lg border bg-card p-4 lg:col-span-4 lg:block',
            mobileTab === 'input' ? 'block' : 'hidden',
          )}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="studio-mode" className="text-xs font-medium">
                Chế độ
              </label>
              <select
                id="studio-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'general' | 'technical')}
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="general">Guided Mode</option>
                <option value="technical">Advanced Mode</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="studio-lang" className="text-xs font-medium">
                Ngôn ngữ Prompt
              </label>
              <select
                id="studio-lang"
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value as 'vi' | 'en')}
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="studio-detail" className="text-xs font-medium">
                Mức chi tiết
              </label>
              <select
                id="studio-detail"
                value={detailLevel}
                onChange={(e) =>
                  setDetailLevel(e.target.value as 'concise' | 'standard' | 'detailed')
                }
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="concise">Ngắn gọn</option>
                <option value="standard">Tiêu chuẩn</option>
                <option value="detailed">Chi tiết</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="studio-task" className="text-xs font-medium">
                Loại tác vụ
              </label>
              <select
                id="studio-task"
                value={taskType}
                onChange={(e) =>
                  setTaskType(
                    e.target.value as
                      'general' | 'writing' | 'coding' | 'analysis' | 'extraction' | 'planning',
                  )
                }
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="general">General</option>
                <option value="writing">Writing</option>
                <option value="coding">Coding</option>
                <option value="analysis">Analysis</option>
                <option value="extraction">Extraction</option>
                <option value="planning">Planning</option>
              </select>
            </div>
          </div>

          {mode === 'technical' && (
            <div className="space-y-1">
              <label htmlFor="studio-provider" className="text-xs font-medium">
                AI Provider (Advanced)
              </label>
              <select
                id="studio-provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'google' | 'openai' | 'anthropic')}
                className="w-full rounded-md border bg-background px-2.5 py-1.5 text-xs"
              >
                <option value="google">Google Gemini (gemini-2.5-flash)</option>
                <option value="openai">OpenAI (gpt-4o)</option>
                <option value="anthropic">Anthropic (claude-sonnet-5-5)</option>
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="studio-raw-input" className="text-xs font-medium">
              Yêu cầu tự nhiên của bạn
            </label>
            <textarea
              id="studio-raw-input"
              rows={8}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Ví dụ: Tôi cần viết email phản hồi khách hàng khiếu nại giao hàng trễ, giọng chuyên nghiệp, đề xuất mã giảm giá..."
              className="w-full rounded-md border bg-background p-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
          </div>

          <Button type="button" className="w-full" disabled={isAnalyzing} onClick={handleAnalyze}>
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang phân tích...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Phân tích yêu cầu
              </>
            )}
          </Button>
        </section>

        {/* Pane 2: Structured Analysis, Editable Sections & Assumptions */}
        <section
          aria-label="Phân tích cấu trúc và giả định"
          className={cn(
            'space-y-4 rounded-lg border bg-card p-4 lg:col-span-4 lg:block',
            mobileTab === 'analysis' ? 'block' : 'hidden',
          )}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Phân tích cấu trúc</h2>
            {analysis && !generated && <Badge variant="assumed">Partial Draft</Badge>}
          </div>

          {!analysis ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Nhập yêu cầu và nhấn &ldquo;Phân tích yêu cầu&rdquo; để xem Objective, Context,
              Constraints, Assumptions và Missing Info.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="an-objective" className="font-medium">
                  Objective (Mục tiêu)
                </label>
                <textarea
                  id="an-objective"
                  rows={2}
                  value={analysis.objective}
                  onChange={(e) => setAnalysis({ ...analysis, objective: e.target.value })}
                  className="w-full rounded-md border bg-background p-2"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="an-context" className="font-medium">
                  Context (Ngữ cảnh)
                </label>
                <textarea
                  id="an-context"
                  rows={2}
                  value={analysis.context}
                  onChange={(e) => setAnalysis({ ...analysis, context: e.target.value })}
                  className="w-full rounded-md border bg-background p-2"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="an-input" className="font-medium">
                  Input (Đầu vào dự kiến)
                </label>
                <input
                  id="an-input"
                  value={analysis.input}
                  onChange={(e) => setAnalysis({ ...analysis, input: e.target.value })}
                  className="w-full rounded-md border bg-background px-2 py-1.5"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="an-task" className="font-medium">
                  Task (Nhiệm vụ cốt lõi)
                </label>
                <textarea
                  id="an-task"
                  rows={2}
                  value={analysis.task}
                  onChange={(e) => setAnalysis({ ...analysis, task: e.target.value })}
                  className="w-full rounded-md border bg-background p-2"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="an-constraints" className="font-medium">
                  Constraints (Ràng buộc — mỗi dòng một ý)
                </label>
                <textarea
                  id="an-constraints"
                  rows={2}
                  value={analysis.constraints.join('\n')}
                  onChange={(e) =>
                    setAnalysis({
                      ...analysis,
                      constraints: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                    })
                  }
                  className="w-full rounded-md border bg-background p-2"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="an-output" className="font-medium">
                  Expected Output (Đầu ra kỳ vọng)
                </label>
                <textarea
                  id="an-output"
                  rows={2}
                  value={analysis.expectedOutput}
                  onChange={(e) => setAnalysis({ ...analysis, expectedOutput: e.target.value })}
                  className="w-full rounded-md border bg-background p-2"
                />
              </div>

              {analysis.assumptions.length > 0 && (
                <div className="space-y-1.5 rounded-md border border-status-assumed/30 bg-status-assumed/5 p-2.5">
                  <p className="font-semibold">Assumptions (Giả định — cần bạn xác nhận)</p>
                  <ul className="space-y-1.5">
                    {analysis.assumptions.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          id={`assume-${idx}`}
                          checked={Boolean(confirmedAssumptions[idx])}
                          onChange={(e) =>
                            setConfirmedAssumptions((prev) => ({
                              ...prev,
                              [idx]: e.target.checked,
                            }))
                          }
                          className="mt-0.5"
                        />
                        <label htmlFor={`assume-${idx}`} className="flex-1">
                          <Badge
                            variant={confirmedAssumptions[idx] ? 'confirmed' : 'assumed'}
                            className="mr-1.5"
                          >
                            {confirmedAssumptions[idx] ? 'Confirmed' : 'Assumed'}
                          </Badge>
                          <span>{item.statement}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.missingInformation.length > 0 && (
                <div className="space-y-1 rounded-md border p-2.5">
                  <p className="font-semibold">Missing Information (Thông tin còn thiếu)</p>
                  <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                    {analysis.missingInformation.map((m, idx) => (
                      <li key={idx}>
                        <span className="font-medium text-foreground">{m.topic}:</span> {m.question}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Button
                type="button"
                className="w-full"
                disabled={isGenerating}
                onClick={handleGenerateFinalPrompt}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Đang tạo Final Prompt...
                  </>
                ) : (
                  'Tạo Final Prompt'
                )}
              </Button>
            </div>
          )}
        </section>

        {/* Pane 3: Final Prompt, Variables, Copy / Export / Save */}
        <section
          aria-label="Final Prompt và Xuất bản"
          className={cn(
            'space-y-4 rounded-lg border bg-card p-4 lg:col-span-4 lg:block',
            mobileTab === 'result' ? 'block' : 'hidden',
          )}
        >
          <h2 className="text-sm font-semibold">Final Prompt</h2>
          {initialDraft && (
            <p className="text-xs text-muted-foreground">
              Bản nháp độc lập từ phase prompt. Kết quả chạy theo phase được ghi nhận từ prompt gốc.
            </p>
          )}

          {!editedFinalPrompt ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              Chỉnh sửa hoặc xác nhận phân tích ở cột giữa, sau đó nhấn &ldquo;Tạo Final
              Prompt&rdquo;.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              {mode === 'technical' && (
                <div className="space-y-1">
                  <label htmlFor="final-system" className="font-medium">
                    System Prompt (Advanced)
                  </label>
                  <textarea
                    id="final-system"
                    rows={3}
                    value={editedSystemPrompt}
                    onChange={(e) => setEditedSystemPrompt(e.target.value)}
                    className="w-full rounded-md border bg-background p-2 font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="final-prompt" className="font-medium">
                  Structured Prompt
                </label>
                <textarea
                  id="final-prompt"
                  rows={10}
                  value={editedFinalPrompt}
                  onChange={(e) => setEditedFinalPrompt(e.target.value)}
                  className="w-full rounded-md border bg-background p-2.5 font-mono text-xs"
                />
              </div>

              {detectedVariables.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detectedVariables.map((v) => (
                    <Badge key={v} variant="outline" className="font-mono">
                      {`{{${v}}}`}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Copy
                </Button>
                <Button type="button" size="sm" disabled={isSaving} onClick={handleSaveVersion}>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {isSaving ? 'Đang lưu...' : 'Save Version'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleExport('markdown')}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export .md
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleExport('json')}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export .json
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
