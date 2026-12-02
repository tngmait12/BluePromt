import type { z } from 'zod/v4';
import type { WorkspaceAITaskId } from '@/modules/ai-execution/domain/task-registry';
import type {
  ambiguityDetectionOutputSchema,
  conflictDetectionOutputSchema,
  ExtractedRequirement,
  suggestionGenerationOutputSchema,
} from '../domain/analysis-schemas';

interface EvaluationFixture {
  brief: string;
  outputs: {
    requirement_extraction: { requirements: ExtractedRequirement[] };
    ambiguity_detection: z.infer<typeof ambiguityDetectionOutputSchema>;
    conflict_detection: z.infer<typeof conflictDetectionOutputSchema>;
    suggestion_generation?: z.infer<typeof suggestionGenerationOutputSchema>;
  } & Partial<Record<WorkspaceAITaskId, unknown>>;
}

const item = (
  code: string,
  category: ExtractedRequirement['category'],
  evidence: string,
  title = evidence,
): ExtractedRequirement => ({
  code,
  category,
  title,
  evidence,
  description: evidence,
  priority: 'must',
});

const clearRequirements = [
  item('GOAL-1', 'goal', 'Help librarians inventory books.'),
  item('ACTOR-1', 'actor', 'Only librarians use the app.'),
  item('FUNC-1', 'functional', 'Import a book list and show duplicates.'),
  item('OUTPUT-1', 'input_output', 'Read and export CSV.'),
  item('AC-1', 'acceptance_criteria', 'A duplicate ISBN appears once in the warning list.'),
];
const layoutOptions = [
  {
    text: 'Search and filters',
    pros: 'Works well on small screens.',
    cons: 'Users must enter a query.',
  },
  {
    text: 'Browse by category',
    pros: 'Supports exploration.',
    cons: 'Requires category maintenance.',
  },
];
const deploymentOptions = [
  { text: 'Private cloud', pros: 'Centralized oversight.', cons: 'Requires service access.' },
  { text: 'Local only', pros: 'Records stay on the device.', cons: 'No remote access.' },
];

export const requirementEvaluationFixtures = {
  clear: {
    brief: clearRequirements.map((requirement) => requirement.evidence).join(' '),
    outputs: {
      requirement_extraction: { requirements: clearRequirements },
      ambiguity_detection: { findings: [] },
      conflict_detection: { conflicts: [] },
    },
  },
  ambiguous: {
    brief:
      'Help residents find public books. Make discovery easy. Do not sell books. Add online checkout anyway. The catalog is the most accurate in the country.',
    outputs: {
      requirement_extraction: {
        requirements: [
          item('GOAL-1', 'goal', 'Help residents find public books.'),
          item('UX-1', 'non_functional', 'Make discovery easy.'),
          item('SCOPE-1', 'constraint', 'Do not sell books.'),
          item('FUNC-1', 'functional', 'Add online checkout anyway.'),
        ],
      },
      ambiguity_detection: {
        findings: [
          {
            kind: 'out_of_scope',
            summary: 'Checkout exceeds scope',
            reason: 'The catalog excludes sales.',
            importance: 'informational',
            impact: 'scope',
            requirementCodes: ['SCOPE-1', 'FUNC-1'],
            evidence: ['Add online checkout anyway.'],
          },
          {
            kind: 'unverifiable_claim',
            summary: 'Accuracy ranking lacks a source',
            reason: 'No comparison data was supplied.',
            importance: 'informational',
            impact: 'other',
            requirementCodes: [],
            evidence: ['The catalog is the most accurate in the country.'],
          },
          {
            kind: 'ambiguity',
            summary: 'Discovery criteria unclear',
            reason: 'The navigation pattern affects the first screen.',
            importance: 'material',
            impact: 'user_journey',
            requirementCodes: ['UX-1'],
            evidence: ['Make discovery easy.'],
          },
        ],
      },
      conflict_detection: { conflicts: [] },
      suggestion_generation: {
        questions: [
          {
            text: 'How should residents find books?',
            reason: 'This defines navigation.',
            issueCodes: ['ISSUE-1'],
            options: layoutOptions,
            defaultOption: 0,
          },
        ],
      },
    },
  },
  blocked: {
    brief:
      'Track and protect patient appointments. Store patient records. Export availability as CSV.',
    outputs: {
      requirement_extraction: {
        requirements: [
          item('GOAL-1', 'goal', 'Track and protect patient appointments.'),
          item('DATA-1', 'functional', 'Store patient records.'),
          item('CSV-1', 'input_output', 'Export availability as CSV.'),
        ],
      },
      ambiguity_detection: {
        findings: [
          {
            kind: 'missing_information',
            summary: 'Storage policy is undefined',
            reason: 'The team must choose a permitted deployment before storing records.',
            importance: 'critical',
            impact: 'data_security',
            requirementCodes: ['DATA-1'],
            evidence: ['Store patient records.'],
          },
        ],
      },
      conflict_detection: { conflicts: [] },
      suggestion_generation: {
        questions: [
          {
            text: 'What deployment is permitted for patient records?',
            reason: 'Storage needs an explicit security decision.',
            issueCodes: ['ISSUE-1'],
            options: deploymentOptions,
            defaultOption: null,
          },
        ],
      },
    },
  },
  conflict: {
    brief:
      'Help librarians share inventory. The system must never connect to a network. All devices must synchronize in real time over the network.',
    outputs: {
      requirement_extraction: {
        requirements: [
          item('GOAL-1', 'goal', 'Help librarians share inventory.'),
          item('OFFLINE-1', 'constraint', 'The system must never connect to a network.'),
          item(
            'SYNC-1',
            'functional',
            'All devices must synchronize in real time over the network.',
          ),
        ],
      },
      ambiguity_detection: { findings: [] },
      conflict_detection: {
        conflicts: [
          {
            summary: 'Offline-only conflicts with live synchronization',
            reason: 'Live sync requires the network which the offline constraint forbids.',
            importance: 'critical',
            impact: 'architecture',
            requirementCodes: ['OFFLINE-1', 'SYNC-1'],
            evidence: [
              'The system must never connect to a network.',
              'All devices must synchronize in real time over the network.',
            ],
          },
        ],
      },
      suggestion_generation: {
        questions: [
          {
            text: 'Which constraint should govern synchronization?',
            reason: 'Both requirements cannot hold for the same deployment.',
            issueCodes: ['ISSUE-1'],
            options: [
              {
                text: 'Use offline import/export',
                pros: 'Keeps offline operation.',
                cons: 'No live updates.',
              },
              {
                text: 'Allow a private network',
                pros: 'Enables live updates.',
                cons: 'Requires a network exception.',
              },
            ],
            defaultOption: null,
          },
        ],
      },
    },
  },
} satisfies Record<string, EvaluationFixture>;
