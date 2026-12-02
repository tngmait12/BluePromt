'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  requirementCategories,
  requirementPriorities,
} from '@/modules/workspace/domain/analysis-schemas';
import type { RequirementFields } from '@/modules/workspace/domain/workspace-model';
import { fieldClass } from './project-brief-form';

export const categoryLabels: Record<RequirementFields['category'], string> = {
  goal: 'Mục tiêu',
  actor: 'Đối tượng sử dụng',
  context: 'Bối cảnh',
  functional: 'Chức năng',
  non_functional: 'Phi chức năng',
  input_output: 'Đầu vào và đầu ra',
  constraint: 'Ràng buộc',
  dependency: 'Phụ thuộc',
  acceptance_criteria: 'Tiêu chí chấp nhận',
  assumption: 'Giả định',
  unknown: 'Thông tin chưa rõ',
};

export function RequirementEditor({
  item,
  disabled,
  onSave,
  onDiscard,
}: {
  item?: RequirementFields;
  disabled: boolean;
  onSave: (input: RequirementFields) => void;
  onDiscard?: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      title: String(data.get('title')),
      description: String(data.get('description')),
      category: data.get('category') as RequirementFields['category'],
      priority: data.get('priority') as RequirementFields['priority'],
    });
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1 text-sm">
        <span>Tiêu đề</span>
        <input
          className={fieldClass}
          name="title"
          required
          maxLength={150}
          defaultValue={item?.title}
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Mô tả</span>
        <textarea
          className={fieldClass}
          name="description"
          required
          maxLength={1200}
          rows={3}
          defaultValue={item?.description}
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block space-y-1 text-sm">
          <span>Nhóm</span>
          <select
            className={fieldClass}
            name="category"
            defaultValue={item?.category ?? 'functional'}
          >
            {requirementCategories.map((value) => (
              <option key={value} value={value}>
                {categoryLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>Ưu tiên</span>
          <select className={fieldClass} name="priority" defaultValue={item?.priority ?? 'should'}>
            {requirementPriorities.map((value) => (
              <option key={value} value={value}>
                {value.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={disabled}>
          Lưu yêu cầu
        </Button>
        {onDiscard && (
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onDiscard}>
            Loại đề xuất
          </Button>
        )}
      </div>
    </form>
  );
}
