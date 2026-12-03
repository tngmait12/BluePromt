import 'server-only';
import { listSpecificationTemplates, type SpecificationTemplate } from './specification-contract';

function present(template: SpecificationTemplate) {
  return {
    docType: template.docType,
    configDigest: template.configDigest,
    templateVersion: template.templateVersion,
    title: template.title,
    sections: template.sections.map(({ key, heading, roles }) => ({ key, heading, roles })),
    labels: template.settings.labels,
    maxBlocks: template.settings.maxBlocks,
    maxChars: template.settings.maxChars,
  };
}

export function specificationCatalog() {
  const { active, available } = listSpecificationTemplates();
  return { active: active.map(present), available: available.map(present) };
}
export type SpecificationCatalog = ReturnType<typeof specificationCatalog>;
export type SpecificationPresentation = ReturnType<typeof present>;
