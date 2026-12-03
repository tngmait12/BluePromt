import Markdown from 'react-markdown';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import type {
  SpecificationPayload,
  SpecificationSection,
  SpecificationSource,
} from '@/modules/workspace/domain/specification-contract';
import type { SpecificationPresentation } from '@/modules/workspace/domain/specification-presentation';

type ContentKind = SpecificationSection['blocks'][number]['content']['kind'];
const kindVariant: Record<ContentKind, BadgeProps['variant']> = {
  confirmed_fact: 'confirmed',
  assumption: 'assumed',
  pending_decision: 'pending',
  recommendation: 'outline',
};

export function DocumentMarkdown({ children }: { children: string }) {
  return (
    <div className="space-y-2 break-words text-sm leading-relaxed [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:font-semibold [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2">
      <Markdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed>
        {children}
      </Markdown>
    </div>
  );
}

export function documentSourceHref(projectId: string, source: SpecificationSource) {
  const root = '/projects/' + encodeURIComponent(projectId);
  if (source.sourceType === 'requirement')
    return (
      root +
      '/requirements' +
      (source.code ? '#requirement-' + encodeURIComponent(source.code) : '')
    );
  if (source.sourceType === 'decision')
    return root + '/decisions#decision-' + encodeURIComponent(source.sourceId);
  return root;
}

export function DocumentSourceLink({
  projectId,
  source,
}: {
  projectId: string;
  source: SpecificationSource;
}) {
  const kind = { brief: 'Brief', note: 'Ghi chú', requirement: 'Yêu cầu', decision: 'Quyết định' }[
    source.sourceType
  ];
  return (
    <a
      className="underline decoration-muted-foreground/50 underline-offset-2 hover:text-primary"
      href={documentSourceHref(projectId, source)}
    >
      {kind}
      {source.code ? ' ' + source.code : ''}
    </a>
  );
}

export function DocumentMetadata({
  projectId,
  payload,
}: {
  projectId: string;
  payload: SpecificationPayload;
}) {
  return (
    <details className="rounded-lg border bg-muted/20 p-3">
      <summary className="cursor-pointer text-sm font-medium">
        Nguồn tài liệu · {payload.sources.length}
      </summary>
      <dl className="mt-3 grid gap-2 text-xs">
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <div>
            <dt className="inline text-muted-foreground">Template </dt>
            <dd className="inline">{payload.templateVersion}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Brief </dt>
            <dd className="inline">v{payload.briefRevision}</dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">Ngôn ngữ </dt>
            <dd className="inline">{payload.locale.toUpperCase()}</dd>
          </div>
        </div>
        {payload.requirementIds.length > 0 && (
          <div>
            <dt className="mb-1 font-medium">Requirement IDs</dt>
            <dd>
              <ul className="flex flex-wrap gap-2">
                {payload.requirementIds.map((id) => (
                  <li key={id}>
                    <code className="break-all">{id}</code>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
      {payload.sources.length > 0 && (
        <ul className="mt-3 divide-y border-t text-sm">
          {payload.sources.map((source) => (
            <li key={source.ref} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center gap-x-2">
                <DocumentSourceLink projectId={projectId} source={source} />
                <code className="break-all text-xs text-muted-foreground">
                  {source.sourceId} · {source.field}
                </code>
              </div>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                {source.value}
              </p>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export function DocumentSectionPreview({
  section,
  locale,
  labels,
  sources,
  projectId,
}: {
  section: SpecificationSection;
  locale: SpecificationPayload['locale'];
  labels: SpecificationPresentation['labels'];
  sources: SpecificationSource[];
  projectId: string;
}) {
  const sourceMap = new Map(sources.map((source) => [source.ref, source]));
  if (!section.blocks.length)
    return <p className="text-sm text-muted-foreground">Chưa có nội dung cho mục này.</p>;
  return (
    <ul className="space-y-3">
      {section.blocks.map(({ groupKey, role, content }, index) => {
        const refs = 'ref' in content ? [content.ref] : content.refs;
        const quote = 'ref' in content ? sourceMap.get(content.ref) : undefined;
        return (
          <li key={index} className="space-y-2 border-l-2 border-border pl-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={kindVariant[content.kind]}>{labels[locale][content.kind]}</Badge>
              {role !== 'item' && (
                <span className="text-xs text-muted-foreground">
                  {groupKey} · {role.replaceAll('_', ' ')}
                </span>
              )}
            </div>
            {content.kind === 'recommendation' ? (
              <DocumentMarkdown>{content.proposalMd}</DocumentMarkdown>
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {content.kind === 'pending_decision'
                  ? content.question
                  : (quote?.value ?? 'Nguồn không khả dụng.')}
              </p>
            )}
            {refs.length > 0 && (
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {[...new Set(refs)].map((ref) => {
                  const source = sourceMap.get(ref);
                  return (
                    source && (
                      <li key={ref}>
                        <DocumentSourceLink projectId={projectId} source={source} />
                      </li>
                    )
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
