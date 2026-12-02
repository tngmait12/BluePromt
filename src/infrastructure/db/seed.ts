import { config } from 'dotenv';
config({ path: ['.env.local', '.env'] });

import { eq } from 'drizzle-orm';
import { MODEL_CATALOG } from '@/modules/ai-execution/domain/model-catalog';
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
        set: { displayName: p.displayName, secretEnvVarName: p.secretEnvVarName },
      });
  }

  const providerRows = await db.select().from(aiProviders);
  const providerIdBySlug = new Map(providerRows.map((row) => [row.slug, row.id]));

  for (const model of MODEL_CATALOG) {
    if (model.lifecycleStatus !== 'active') continue;
    const providerId = providerIdBySlug.get(model.provider);
    if (!providerId) continue;
    const { modelId: modelSlug, displayName, capabilities } = model;
    const [stored] = await db.insert(aiModels)
      .values({ providerId, modelSlug, displayName, maxContextTokens: capabilities.maxContextTokens })
      .onConflictDoUpdate({
        target: [aiModels.providerId, aiModels.modelSlug],
        set: { displayName, maxContextTokens: capabilities.maxContextTokens },
      })
      .returning({ id: aiModels.id });
    if (!stored) throw new Error('AI model seed did not return an ID');
    await db.insert(aiModelCapabilities)
      .values({
        modelId: stored.id,
        supportsStreaming: capabilities.supportsStreaming,
        supportsStructuredOutput: capabilities.supportsStructuredOutput,
        supportsReasoning: capabilities.supportsReasoning,
      })
      .onConflictDoNothing();
  }

  const [defaultModel] = await db
    .select()
    .from(aiModels)
    .where(eq(aiModels.modelSlug, 'gemini-3.5-flash-lite'))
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
