import { describe, expect, it } from 'vitest';
import { validateAndParseIntakeJson } from '../src/lib/ai/schema';

describe('AI Workload Intake Schema & JSON Validation', () => {
  it('1. accepts valid structured extraction JSON and preserves inferredFields metadata', () => {
    const validJson = JSON.stringify({
      workloads: [
        {
          name: 'Customer Support Chatbot',
          provider: 'openai',
          modelId: 'gpt-4o',
          requestsPerMonth: 40000,
          avgInputTokens: 1200,
          avgOutputTokens: 350,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 60,
          batchEligiblePct: 0,
          inferredFields: ['modelId', 'avgInputTokens', 'avgOutputTokens'],
          missingInformation: ['Exact token lengths were not provided'],
          confidence: 'medium',
          uncertaintyNotes: 'Mapped GPT-4-class to gpt-4o and estimated typical chat token lengths.',
        },
      ],
      overallConfidence: 'medium',
      globalNotes: 'Please confirm estimated token averages before running the calculator.',
    });

    const result = validateAndParseIntakeJson(validJson);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mappedWorkloads).toHaveLength(1);
      expect(result.mappedWorkloads[0].modelId).toBe('gpt-4o');
      expect(result.mappedWorkloads[0].inferredFields).toContain('avgInputTokens');
    }
  });

  it('2. rejects malformed or non-JSON LLM output cleanly', () => {
    const result = validateAndParseIntakeJson('Sure! Here is your workload: { broken json');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.toLowerCase()).toContain('invalid json');
    }
  });

  it('3. rejects LLM output violating schema constraints (negative tokens, >100% batch)', () => {
    const badSchema = JSON.stringify({
      workloads: [
        {
          name: 'Broken Job',
          provider: 'openai',
          modelId: 'gpt-4o',
          requestsPerMonth: -500,
          avgInputTokens: -20,
          avgOutputTokens: 100,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 140,
          batchEligiblePct: 0,
          inferredFields: [],
          missingInformation: [],
          confidence: 'high',
          uncertaintyNotes: '',
        },
      ],
      overallConfidence: 'high',
      globalNotes: '',
    });

    const result = validateAndParseIntakeJson(badSchema);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('schema validation');
    }
  });

  it('4. rejects fabricated or unsupported model IDs and provider mismatches', () => {
    const unsupportedModel = JSON.stringify({
      workloads: [
        {
          name: 'Hallucinated Model',
          provider: 'openai',
          modelId: 'gpt-99-ultra',
          requestsPerMonth: 10000,
          avgInputTokens: 500,
          avgOutputTokens: 100,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 0,
          batchEligiblePct: 0,
          inferredFields: [],
          missingInformation: [],
          confidence: 'high',
          uncertaintyNotes: '',
        },
      ],
      overallConfidence: 'high',
      globalNotes: '',
    });

    const res1 = validateAndParseIntakeJson(unsupportedModel);
    expect(res1.ok).toBe(false);

    const mismatchedProvider = JSON.stringify({
      workloads: [
        {
          name: 'Mismatch',
          provider: 'anthropic',
          modelId: 'gpt-4o',
          requestsPerMonth: 10000,
          avgInputTokens: 500,
          avgOutputTokens: 100,
          taskType: 'chat',
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 0,
          batchEligiblePct: 0,
          inferredFields: [],
          missingInformation: [],
          confidence: 'high',
          uncertaintyNotes: '',
        },
      ],
      overallConfidence: 'high',
      globalNotes: '',
    });

    const res2 = validateAndParseIntakeJson(mismatchedProvider);
    expect(res2.ok).toBe(false);
  });
});
