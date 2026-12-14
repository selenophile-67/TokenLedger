import { z } from 'zod';
import { getModelById } from '../models/catalog.ts';
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadInput,
} from '../../types/optimizer.ts';

export const MAX_INTAKE_LENGTH = 2500;

export const ProviderIdSchema = z.enum([
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'groq',
]);

export const TaskTypeSchema = z.enum([
  'chat',
  'classification_extraction',
  'summarization',
  'code_generation',
  'rag_qa',
  'agentic_multi_step',
]);

export const QualityRequirementSchema = z.enum([
  'must_stay_frontier',
  'good_enough',
  'cheapest_that_works',
]);

export const ExtractedWorkloadSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    provider: ProviderIdSchema,
    modelId: z.string().trim().min(1).max(80),
    requestsPerMonth: z.number().int().positive().max(1_000_000_000),
    avgInputTokens: z.number().int().nonnegative().max(1_000_000),
    avgOutputTokens: z.number().int().nonnegative().max(200_000),
    taskType: TaskTypeSchema,
    qualityRequirement: QualityRequirementSchema,
    repeatedPrefixPct: z.number().min(0).max(100),
    batchEligiblePct: z.number().min(0).max(100),
    inferredFields: z.array(z.string().trim().min(1).max(60)).max(12),
    missingInformation: z.array(z.string().trim().min(1).max(180)).max(12),
    confidence: z.enum(['high', 'medium', 'low']),
    uncertaintyNotes: z.string().trim().max(300),
  })
  .superRefine((data, ctx) => {
    const model = getModelById(data.modelId);
    if (!model) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['modelId'],
        message: `Unsupported modelId "${data.modelId}" not present in verified catalog.`,
      });
      return;
    }
    if (model.provider !== data.provider) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['provider'],
        message: `Model "${data.modelId}" belongs to provider "${model.provider}", not "${data.provider}".`,
      });
    }
    if (data.avgInputTokens === 0 && data.avgOutputTokens === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['avgInputTokens'],
        message: 'Both average input and output tokens cannot be zero.',
      });
    }
  });

export const AiIntakeResponseSchema = z.object({
  workloads: z.array(ExtractedWorkloadSchema).min(1).max(10),
  overallConfidence: z.enum(['high', 'medium', 'low']),
  globalNotes: z.string().trim().max(400),
});

export type ExtractedWorkload = z.infer<typeof ExtractedWorkloadSchema>;
export type AiIntakeResponse = z.infer<typeof AiIntakeResponseSchema>;

export interface ParsedIntakeResult {
  ok: true;
  data: AiIntakeResponse;
  mappedWorkloads: WorkloadInput[];
}

export interface ParsedIntakeError {
  ok: false;
  error: string;
}

export function validateAndParseIntakeJson(
  rawText: string
): ParsedIntakeResult | ParsedIntakeError {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, error: 'Empty response from extraction model.' };
  }

  let parsedUnknown: unknown;
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '');
    parsedUnknown = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Extraction model returned invalid JSON. Please retry or use manual entry.',
    };
  }

  const result = AiIntakeResponseSchema.safeParse(parsedUnknown);
  if (!result.success) {
    const issueSummary = result.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ');
    return {
      ok: false,
      error: `Extracted data failed schema validation (${issueSummary}).`,
    };
  }

  const mappedWorkloads: WorkloadInput[] = result.data.workloads.map((item, idx) => ({
    id: `wl_ai_${Date.now()}_${idx + 1}`,
    name: item.name,
    provider: item.provider as ProviderId,
    modelId: item.modelId,
    requestsPerMonth: item.requestsPerMonth,
    avgInputTokens: item.avgInputTokens,
    avgOutputTokens: item.avgOutputTokens,
    taskType: item.taskType as TaskType,
    qualityRequirement: item.qualityRequirement as QualityRequirement,
    repeatedPrefixPct: Math.round(item.repeatedPrefixPct),
    batchEligiblePct: Math.round(item.batchEligiblePct),
    inferredFields: item.inferredFields,
    notes: [
      item.uncertaintyNotes,
      item.missingInformation.length > 0
        ? `Missing from description: ${item.missingInformation.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' | '),
  }));

  return {
    ok: true,
    data: result.data,
    mappedWorkloads,
  };
}
