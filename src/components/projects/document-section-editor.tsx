import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import type {
  SpecificationPayload,
  SpecificationSection,
  SpecificationSource,
} from '@/modules/workspace/domain/specification-contract';
import type { SpecificationPresentation } from '@/modules/workspace/domain/specification-presentation';
import { DocumentSectionPreview } from './document-preview';

type Block = SpecificationSection['blocks'][number];
type Kind = Block['content']['kind'];
export const documentInput =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const groupPattern = /^[a-z][a-z0-9_-]{0,63}$/;

function emptyContent(kind: Kind): Block['content'] {
  if (kind === 'pending_decision') return { kind, question: '', refs: [] };
  if (kind === 'recommendation') return { kind, proposalMd: '', refs: [] };
  return { kind, ref: '' };
}

function sourceLabel(source: SpecificationSource) {
  const title = source.code ?? source.field;
  return title + ' · ' + source.value.replace(/\s+/g, ' ').slice(0, 105);
}

function editableSources(content: Block['content'], sources: SpecificationSource[]) {
  if (content.kind === 'confirmed_fact')
    return sources.filter(({ sourceStatus }) => sourceStatus === 'confirmed');
  if (content.kind === 'assumption')
    return sources.filter(
      ({ sourceStatus }) => sourceStatus === 'assumed' || sourceStatus === null,
    );
  return sources;
}

function isComplete(block: Block) {
  const { content } = block;
  if (!groupPattern.test(block.groupKey)) return false;
  if ('ref' in content) return Boolean(content.ref);
  if (content.kind === 'pending_decision') return content.question.trim().endsWith('?');
  return Boolean(content.proposalMd.trim()) && content.refs.length > 0;
}

export function DocumentSectionEditor({
  sectionKey,
  blocks,
  onChange,
  onSave,
  onCancel,
  sources,
  presentation,
  locale,
  roles,
  projectId,
  disabled,
}: {
  sectionKey: string;
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  onSave: () => void;
  onCancel: () => void;
  sources: SpecificationSource[];
  presentation: SpecificationPresentation;
  locale: SpecificationPayload['locale'];
  roles: string[];
  projectId: string;
  disabled: boolean;
}) {
  const [showPreview, setShowPreview] = useState(false);
  const previewId = useId();
  const labels = presentation.labels[locale];
  const update = (index: number, block: Block) =>
    onChange(blocks.map((current, position) => (index === position ? block : current)));
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && blocks.every(isComplete)) onSave();
      }}
    >
      {blocks.map((block, index) => {
        const { content } = block;
        const scopedSources = editableSources(content, sources);
        const updateContent = (next: Block['content']) =>
          update(index, { ...block, content: next });
        return (
          <fieldset
            key={index}
            disabled={disabled}
            className="min-w-0 space-y-3 rounded-lg border bg-muted/20 p-3"
          >
            <legend className="px-1 text-sm font-medium">Nội dung {index + 1}</legend>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-40 flex-1 space-y-1 text-sm">
                <span>Phân loại</span>
                <select
                  className={documentInput}
                  value={content.kind}
                  onChange={(event) => updateContent(emptyContent(event.target.value as Kind))}
                >
                  {(Object.keys(labels) as Kind[]).map((kind) => (
                    <option key={kind} value={kind}>
                      {labels[kind]}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onChange(blocks.filter((_, position) => position !== index))}
              >
                Xóa nội dung {index + 1}
              </Button>
            </div>
            {roles.length > 1 && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span>Nhóm nội dung</span>
                  <input
                    className={documentInput}
                    value={block.groupKey}
                    required
                    pattern="[a-z][a-z0-9_\-]{0,63}"
                    onChange={(event) => update(index, { ...block, groupKey: event.target.value })}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span>Vai trò trong nhóm</span>
                  <select
                    className={documentInput}
                    value={block.role}
                    onChange={(event) => update(index, { ...block, role: event.target.value })}
                  >
                    {roles.map((role) => (
                      <option key={role} value={role}>
                        {role.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {'ref' in content ? (
              <label className="block space-y-1 text-sm">
                <span>Nguồn trích dẫn</span>
                <select
                  className={documentInput}
                  value={content.ref}
                  required
                  onChange={(event) => updateContent({ ...content, ref: event.target.value })}
                >
                  <option value="">Chọn nguồn</option>
                  {scopedSources.map((source) => (
                    <option key={source.ref} value={source.ref}>
                      {sourceLabel(source)}
                    </option>
                  ))}
                </select>
                {content.ref && (
                  <span className="block whitespace-pre-wrap break-words text-muted-foreground">
                    {scopedSources.find(({ ref }) => ref === content.ref)?.value}
                  </span>
                )}
              </label>
            ) : (
              <>
                <label className="block space-y-1 text-sm">
                  <span>
                    {content.kind === 'recommendation' ? 'Đề xuất Markdown' : 'Câu hỏi cần làm rõ'}
                  </span>
                  <textarea
                    className={documentInput + ' min-h-24 resize-y'}
                    maxLength={presentation.maxChars}
                    required
                    value={
                      content.kind === 'recommendation' ? content.proposalMd : content.question
                    }
                    onChange={(event) =>
                      updateContent(
                        content.kind === 'recommendation'
                          ? { ...content, proposalMd: event.target.value }
                          : { ...content, question: event.target.value },
                      )
                    }
                  />
                </label>
                <details>
                  <summary className="cursor-pointer text-sm">
                    Nguồn liên quan · {content.refs.length}
                  </summary>
                  <div className="mt-2 max-h-44 space-y-2 overflow-auto">
                    {scopedSources.map((source) => (
                      <label
                        key={source.ref}
                        className="flex items-start gap-2 break-words text-sm"
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={content.refs.includes(source.ref)}
                          disabled={!content.refs.includes(source.ref) && content.refs.length >= 12}
                          onChange={(event) =>
                            updateContent({
                              ...content,
                              refs: event.target.checked
                                ? [...content.refs, source.ref]
                                : content.refs.filter((ref) => ref !== source.ref),
                            })
                          }
                        />
                        <span>{sourceLabel(source)}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </>
            )}
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !roles.length || blocks.length >= presentation.maxBlocks}
          onClick={() =>
            onChange([
              ...blocks,
              {
                groupKey: blocks.at(-1)?.groupKey ?? 'item',
                role: roles[0]!,
                content: emptyContent('pending_decision'),
              },
            ])
          }
        >
          Thêm nội dung
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={showPreview}
          aria-controls={previewId}
          onClick={() => setShowPreview(!showPreview)}
        >
          {showPreview ? 'Ẩn xem trước' : 'Xem trước chỉnh sửa'}
        </Button>
        <Button type="submit" size="sm" disabled={disabled || !blocks.every(isComplete)}>
          Lưu thành phiên bản mới
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={onCancel}>
          Hủy sửa
        </Button>
      </div>
      {showPreview && (
        <div id={previewId} className="rounded-lg border p-3">
          <DocumentSectionPreview
            section={{ key: sectionKey, blocks }}
            locale={locale}
            labels={presentation.labels}
            sources={sources}
            projectId={projectId}
          />
        </div>
      )}
    </form>
  );
}
