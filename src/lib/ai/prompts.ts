import { Type } from '@google/genai';
import { MODEL_CATALOG } from '../models/catalog.ts';

const MODEL_MENU = MODEL_CATALOG.map(
  (m) => `- provider: "${m.provider}", modelId: "${m.id}" (${m.name}, tier: ${m.tier})`
).join('\n');

export const AI_INTAKE_SYSTEM_PROMPT = `You are a deterministic workload-extraction parser for TokenLedger, an LLM API cost optimization platform.
Your ONLY job is to extract structured LLM workload specifications from a user's plain-English description into strict JSON.

CRITICAL RULES:
1. NEVER calculate costs, prices, savings, or model downgrade recommendations.
2. NEVER invent provider or model IDs outside the exact allowlist below.
3. If the user mentions a generic model class (e.g., "GPT-4-class", "Claude Sonnet", "Gemini Pro", "Llama 70B"), map it to the closest matching modelId from the allowlist and ALWAYS add "provider" and/or "modelId" to "inferredFields".
4. NEVER silently fabricate missing volume, token counts, repeated prefix %, or batch eligibility %. When a numeric detail is omitted:
   - Choose a transparent, conservative engineering placeholder (e.g., 800 input / 250 output tokens for chat; 500 input / 80 output for classification; 2500 input / 400 output for summarization; 1500 input / 600 output for code; 3000 input / 350 output for RAG; 2500 input / 500 output for agentic).
   - Add that exact field name ("requestsPerMonth", "avgInputTokens", "avgOutputTokens", "repeatedPrefixPct", "batchEligiblePct", "qualityRequirement") to "inferredFields".
   - Explicitly list what the user did not specify in "missingInformation" so the review UI flags it for human confirmation.
5. Set "repeatedPrefixPct" > 0 ONLY if the user mentions system prompts, shared context, templates, or few-shot examples (e.g., "long system prompt" -> 60% estimated, marked in inferredFields). Otherwise 0.
6. Set "batchEligiblePct" > 0 ONLY if the user mentions nightly jobs, offline processing, bulk backfills, or async pipelines (e.g., "nightly ticket job" -> 100%, marked in inferredFields). Otherwise 0.
7. Set "confidence" to "high" only when provider, model, and request volume are explicitly stated; "medium" when 1–2 key parameters are estimated; "low" when description is vague.

ALLOWED PROVIDER & MODEL CATALOG:
${MODEL_MENU}

ALLOWED taskType VALUES:
- "chat"
- "classification_extraction"
- "summarization"
- "code_generation"
- "rag_qa"
- "agentic_multi_step"

ALLOWED qualityRequirement VALUES:
- "must_stay_frontier"
- "good_enough"
- "cheapest_that_works"`;

export function buildIntakeUserPrompt(description: string): string {
  return `Extract every distinct LLM API workload described below into the required JSON schema. Mark every estimated or defaulted field in "inferredFields" and list omitted details in "missingInformation".

USER DESCRIPTION:
"""
${description.trim()}
"""`;
}

export const AI_INTAKE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    workloads: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Short descriptive workload name (e.g. Customer Support Chatbot)' },
          provider: { type: Type.STRING, description: 'One of: openai, anthropic, google, mistral, deepseek, groq' },
          modelId: { type: Type.STRING, description: 'Exact modelId from the allowed catalog' },
          requestsPerMonth: { type: Type.INTEGER, description: 'Estimated or stated monthly request count (>0)' },
          avgInputTokens: { type: Type.INTEGER, description: 'Average input tokens per request (>=0)' },
          avgOutputTokens: { type: Type.INTEGER, description: 'Average output tokens per request (>=0)' },
          taskType: { type: Type.STRING, description: 'One of the 6 allowed taskType values' },
          qualityRequirement: { type: Type.STRING, description: 'One of: must_stay_frontier, good_enough, cheapest_that_works' },
          repeatedPrefixPct: { type: Type.NUMBER, description: 'Percentage (0-100) of input tokens that are repeated prefixes' },
          batchEligiblePct: { type: Type.NUMBER, description: 'Percentage (0-100) of requests tolerating up to 24h latency' },
          inferredFields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact field names whose values were estimated or inferred rather than explicitly stated',
          },
          missingInformation: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Human-readable list of details missing from the prompt that the user should review',
          },
          confidence: { type: Type.STRING, description: 'high, medium, or low' },
          uncertaintyNotes: { type: Type.STRING, description: 'Brief disclosure of key assumptions made during extraction' },
        },
        required: [
          'name',
          'provider',
          'modelId',
          'requestsPerMonth',
          'avgInputTokens',
          'avgOutputTokens',
          'taskType',
          'qualityRequirement',
          'repeatedPrefixPct',
          'batchEligiblePct',
          'inferredFields',
          'missingInformation',
          'confidence',
          'uncertaintyNotes',
        ],
      },
    },
    overallConfidence: { type: Type.STRING, description: 'high, medium, or low' },
    globalNotes: { type: Type.STRING, description: 'Summary of extraction assumptions or ambiguity' },
  },
  required: ['workloads', 'overallConfidence', 'globalNotes'],
};
