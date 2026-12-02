import { config } from 'dotenv';
config({ path: ['.env.local', '.env'] });

import { eq } from 'drizzle-orm';
import { getDb } from './client';
import {
  aiModelCapabilities,
  aiModels,
  aiProviders,
  aiTaskConfigs,
  promptTemplates,
} from './schema';

/**
 * Idempotent seed for system catalog & templates ONLY.
 * Contains NO personal user data and NO plaintext API secrets.
 */
async function seedCatalog() {
  const db = getDb();

  const providers = [
    { slug: 'openai', displayName: 'OpenAI', secretEnvVarName: 'OPENAI_API_KEY' },
    { slug: 'anthropic', displayName: 'Anthropic', secretEnvVarName: 'ANTHROPIC_API_KEY' },
    {
      slug: 'google',
      displayName: 'Google Gemini',
      secretEnvVarName: 'GOOGLE_GENERATIVE_AI_API_KEY',
    },
  ] as const;

  for (const p of providers) {
    await db
      .insert(aiProviders)
      .values(p)
      .onConflictDoUpdate({
        target: aiProviders.slug,
        set: { displayName: p.displayName, secretEnvVarName: p.secretEnvVarName, isEnabled: true },
      });
  }

  const providerRows = await db.select().from(aiProviders);
  const providerIdBySlug = new Map(providerRows.map((row) => [row.slug, row.id]));

  const models = [
    {
      providerSlug: 'openai',
      modelSlug: 'gpt-4o',
      displayName: 'GPT-4o',
      maxContextTokens: 128000,
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: false,
    },
    {
      providerSlug: 'anthropic',
      modelSlug: 'claude-sonnet-5-5',
      displayName: 'Claude Sonnet 5.5',
      maxContextTokens: 1000000,
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
    },
    {
      providerSlug: 'google',
      modelSlug: 'gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      maxContextTokens: 1000000,
      supportsStreaming: true,
      supportsStructuredOutput: true,
      supportsReasoning: true,
    },
  ] as const;

  for (const m of models) {
    const providerId = providerIdBySlug.get(m.providerSlug);
    if (!providerId) continue;

    await db
      .insert(aiModels)
      .values({
        providerId,
        modelSlug: m.modelSlug,
        displayName: m.displayName,
        maxContextTokens: m.maxContextTokens,
        isEnabled: true,
      })
      .onConflictDoUpdate({
        target: [aiModels.providerId, aiModels.modelSlug],
        set: { displayName: m.displayName, maxContextTokens: m.maxContextTokens, isEnabled: true },
      });

    const [modelRow] = await db
      .select()
      .from(aiModels)
      .where(eq(aiModels.modelSlug, m.modelSlug))
      .limit(1);

    if (modelRow) {
      await db
        .insert(aiModelCapabilities)
        .values({
          modelId: modelRow.id,
          supportsStreaming: m.supportsStreaming,
          supportsStructuredOutput: m.supportsStructuredOutput,
          supportsReasoning: m.supportsReasoning,
        })
        .onConflictDoUpdate({
          target: aiModelCapabilities.modelId,
          set: {
            supportsStreaming: m.supportsStreaming,
            supportsStructuredOutput: m.supportsStructuredOutput,
            supportsReasoning: m.supportsReasoning,
          },
        });
    }
  }

  const [defaultModel] = await db
    .select()
    .from(aiModels)
    .where(eq(aiModels.modelSlug, 'gemini-2.5-flash'))
    .limit(1);

  if (defaultModel) {
    const taskTypes = [
      'requirement_extraction',
      'ambiguity_detection',
      'suggestion_generation',
      'prompt_optimization',
      'prompt_evaluation',
      'product_spec_generation',
    ];

    for (const taskType of taskTypes) {
      await db
        .insert(aiTaskConfigs)
        .values({
          taskType,
          recommendedModelId: defaultModel.id,
          defaultTemperature: '0.20',
          maxOutputTokens: 4096,
        })
        .onConflictDoNothing({ target: aiTaskConfigs.taskType });
    }
  }

  const templates = [
    {
      slug: 'structured-analysis-vi',
      title: 'Phân tích tài liệu có cấu trúc',
      taskType: 'analysis',
      templateContent:
        'Phân tích {{document_topic}} cho đối tượng {{audience}}. Trả về tóm tắt, 3 rủi ro chính và khuyến nghị hành động.',
      variablesSchema: [
        { name: 'document_topic', description: 'Chủ đề tài liệu', required: true },
        { name: 'audience', description: 'Đối tượng đọc', required: true },
      ],
    },
    {
      slug: 'code-review-checklist',
      title: 'Code Review Checklist',
      taskType: 'coding',
      templateContent:
        'Review đoạn mã {{language}} sau theo tiêu chí: correctness, security, maintainability.\n\nCode:\n{{code_snippet}}',
      variablesSchema: [
        { name: 'language', description: 'Ngôn ngữ lập trình', required: true },
        { name: 'code_snippet', description: 'Đoạn mã cần review', required: true },
      ],
    },
  ];

  for (const tpl of templates) {
    await db
      .insert(promptTemplates)
      .values(tpl)
      .onConflictDoUpdate({
        target: promptTemplates.slug,
        set: {
          title: tpl.title,
          taskType: tpl.taskType,
          templateContent: tpl.templateContent,
          variablesSchema: tpl.variablesSchema,
          isActive: true,
        },
      });
  }

  console.info('Catalog seed completed successfully.');
}

seedCatalog()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Catalog seed failed:', err);
    process.exit(1);
  });
