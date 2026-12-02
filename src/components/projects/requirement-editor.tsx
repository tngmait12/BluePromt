'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  requirementCategories,
  requirementPriorities,
} from '@/modules/workspace/domain/analysis-schemas';
import {
  plannerCategories,
  requirementStatuses,
  type RequirementInput,
  type RequirementStatus,
} from '@/modules/workspace/domain/project-planner';
import type {
  Decision,
  Requirement,
  RequirementFields,
} from '@/modules/workspace/domain/workspace-model';
import { fieldClass } from './project-brief-form';

export const categoryLabels: Record<Requirement['category'], string> = {
  goal: 'Mục tiêu',
  actor: 'Đối tượng sử dụng',
  context: 'Bối cảnh',
  functional: 'Tính năng',
  non_functional: 'Phi chức năng',
  input_output: 'Đầu vào và đầu ra',
  constraint: 'Ràng buộc',
  dependency: 'Phụ thuộc',
  acceptance_criteria: 'Tiêu chí chấp nhận',
  assumption: 'Giả định',
  unknown: 'Thông tin chưa rõ',
  business_rule: 'Quy tắc nghiệp vụ',
};

export const requirementStatusLabels: Record<RequirementStatus, string> = {
  pending: 'Đang chờ',
  assumed: 'Giả định',
  confirmed: 'Đã xác nhận',
  rejected: 'Đã từ chối',
};

type EditorProps = { disabled: boolean } & (
  | {
      planner?: undefined;
      item?: RequirementFields;
      onSave: (input: RequirementFields) => void;
      onDiscard?: () => void;
    }
  | {
      planner: Pick<Decision, 'id' | 'topic' | 'status'>[];
      item?: Requirement;
      onSave: (input: RequirementInput) => void;
      onDiscard?: never;
    }
);

export function RequirementEditor(props: EditorProps) {
  const { item, disabled, planner, onDiscard } = props;
  const [status, setStatus] = useState(planner ? (props.item?.status ?? 'pending') : 'pending');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      title: String(data.get('title')),
      description: String(data.get('description')),
      priority: data.get('priority') as RequirementFields['priority'],
    };
    if (props.planner) {
      props.onSave({
        ...fields,
        category: data.get('category') as Requirement['category'],
        status,
        decisionId: String(data.get('decisionId') || '') || null,
        expectedUpdatedAt: props.item?.updatedAt,
      });
    } else {
      props.onSave({ ...fields, category: data.get('category') as RequirementFields['category'] });
    }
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
            {(planner ? plannerCategories : requirementCategories).map((value) => (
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
      {props.planner && (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span>Trạng thái yêu cầu</span>
              <select
                name="status"
                className={fieldClass}
                value={status}
                onChange={(event) => setStatus(event.target.value as RequirementStatus)}
              >
                {requirementStatuses.map((value) => (
                  <option key={value} value={value}>
                    {requirementStatusLabels[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0 space-y-1 text-sm">
              <span>Quyết định liên quan</span>
              <select
                name="decisionId"
                className={fieldClass}
                defaultValue={props.item?.decisionId ?? ''}
              >
                <option value="">Không liên kết</option>
                {props.planner.map((decision) => (
                  <option key={decision.id} value={decision.id}>
                    {decision.topic} · {decision.status}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {status === 'confirmed' && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" required className="mt-0.5" /> Xác nhận nội dung này vào phạm
              vi dự án
            </label>
          )}
        </div>
      )}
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
