'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AnswerRequest } from '@/modules/workspace/domain/workspace-contract';
import type { ClarificationQuestion } from '@/modules/workspace/domain/workspace-model';
import { fieldClass } from './project-brief-form';

export function ClarificationCard({
  question,
  disabled,
  onAnswer,
}: {
  question: ClarificationQuestion;
  disabled: boolean;
  onAnswer: (input: AnswerRequest) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState(
    question.latestAnswer?.status === 'Rejected' ? '' : (question.latestAnswer?.text ?? ''),
  );
  const { latestAnswer } = question;
  const send = (status: AnswerRequest['resolutionStatus']) =>
    onAnswer({
      resolutionStatus: status,
      expectedAnswerId: latestAnswer?.id ?? null,
      ...(status === 'Rejected'
        ? {}
        : selected
          ? { suggestionId: selected }
          : { answerText: text.trim() }),
    });
  return (
    <article
      aria-labelledby={`question-${question.id}`}
      className="min-w-0 space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap gap-2">
        <Badge variant={question.required ? 'default' : 'outline'}>
          {question.required ? 'Bắt buộc' : 'Tùy chọn'}
        </Badge>
        <Badge variant="secondary">{question.decisionStatus}</Badge>
      </div>
      <h3 id={`question-${question.id}`} tabIndex={-1} className="break-words font-semibold">
        {question.text}
      </h3>
      {question.reason && (
        <p className="break-words text-sm text-muted-foreground">{question.reason}</p>
      )}
      <div className="flex flex-wrap gap-2 text-xs">
        {question.issueCodes.map((code) => (
          <a key={code} href={`#analysis-issue-${code}`} className="underline underline-offset-2">
            {code}
          </a>
        ))}
      </div>
      {latestAnswer && (
        <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">
          {latestAnswer.status} · {latestAnswer.text || 'Đã từ chối đề xuất'}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send('Confirmed');
        }}
        className="space-y-3"
      >
        <fieldset className="space-y-2" disabled={disabled}>
          <legend className="mb-1 text-sm font-medium">Phương án đề xuất</legend>
          {question.suggestions.map((option) => (
            <label
              key={option.id}
              className="flex items-start gap-2 rounded-md border p-3 text-sm has-checked:border-primary"
            >
              <input
                type="radio"
                name={`option-${question.id}`}
                checked={selected === option.id}
                className="mt-1"
                onChange={() => {
                  setSelected(option.id);
                  setText('');
                }}
              />
              <span className="min-w-0 break-words">
                <span className="block font-medium">{option.text}</span>
                <span className="block text-xs text-muted-foreground">
                  {option.isDefault ? 'Mặc định · ' : ''}
                  {option.status}
                </span>
                <span className="mt-1 block text-xs">
                  <strong>Ưu điểm</strong> {option.pros}
                </span>
                <span className="block text-xs">
                  <strong>Nhược điểm</strong> {option.cons}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="block space-y-1 text-sm">
          <span>Câu trả lời của bạn</span>
          <textarea
            className={fieldClass}
            rows={2}
            maxLength={1200}
            value={text}
            disabled={disabled}
            onChange={(event) => {
              setText(event.target.value);
              setSelected(null);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={disabled || (!text.trim() && !selected)}>
            Xác nhận câu trả lời
          </Button>
          {!question.required && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => send('Assumed')}
            >
              Dùng tạm {text.trim() || selected ? 'câu trả lời' : 'mặc định'}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || latestAnswer?.status === 'Rejected'}
            onClick={() => send('Rejected')}
          >
            Từ chối đề xuất
          </Button>
        </div>
      </form>
    </article>
  );
}
