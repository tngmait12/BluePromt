import 'server-only';
import definition from '../../../../source/config/workflows/software-development.v1.json';
import { workflowTemplateSchema } from '../domain/workflow-contract';
import { validateGraph } from '../domain/workflow-rules';

export const defaultTemplateId = 'f1000000-0000-4000-8000-000000000001';
export const defaultWorkflowTemplate = workflowTemplateSchema.parse(definition);
validateGraph(defaultWorkflowTemplate);
