import { describe, expect, it } from 'vitest';
import {
  calculateBaseModelMonthlyCost,
  calculatePromptCachingOnModel,
  runCostOptimizationEngine,
  validateWorkloads,
} from '../src/lib/calculator/cost-engine';
import { getModelById } from '../src/lib/models/catalog';
import type { WorkloadInput } from '../src/types/optimizer';

function makeWorkload(overrides: Partial<WorkloadInput> = {}): WorkloadInput {
  return {
    id: 'wl_test_1',
    name: 'Test Workload',
    provider: 'openai',
    modelId: 'gpt-4o',
    requestsPerMonth: 100_000,
    avgInputTokens: 2000,
    avgOutputTokens: 500,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 0,
    batchEligiblePct: 0,
    ...overrides,
  };
}

describe('Deterministic Cost Optimization Engine', () => {
  it('1. calculates exact monthly input and output expenditure from per-1M pricing', () => {
    const gpt4o = getModelById('gpt-4o')!;
    // 100,000 * 2,000 = 200M input tokens @ $2.50/1M = $500
    // 100,000 * 500 = 50M output tokens @ $10.00/1M = $500
    const cost = calculateBaseModelMonthlyCost(gpt4o, 100_000, 2000, 500);
    expect(cost.inputCost).toBeCloseTo(500, 6);
    expect(cost.outputCost).toBeCloseTo(500, 6);
    expect(cost.totalCost).toBeCloseTo(1000, 6);
  });

  it('2. respects quality requirements during model downgrade evaluation', () => {
    const frontierOnly = runCostOptimizationEngine(
      [makeWorkload({ qualityRequirement: 'must_stay_frontier' })],
      { routingSimplePct: 70 }
    );
    const frontierRes = frontierOnly.workloadResults[0];
    expect(frontierRes.selectedModel.taskQualityTiers.chat).toBe('frontier');
    expect(frontierRes.routingSavings).toBe(0);

    const goodEnough = runCostOptimizationEngine(
      [makeWorkload({ qualityRequirement: 'good_enough' })],
      { routingSimplePct: 0 }
    );
    const midRes = goodEnough.workloadResults[0];
    expect(['frontier', 'mid_tier']).toContain(midRes.selectedModel.taskQualityTiers.chat);
    expect(midRes.downgradeSavings).toBeGreaterThan(0);

    const cheapest = runCostOptimizationEngine(
      [makeWorkload({ qualityRequirement: 'cheapest_that_works' })],
      { routingSimplePct: 0 }
    );
    expect(cheapest.workloadResults[0].selectedModel.id).toBe('llama-3.1-8b-instant');
  });

  it('3. computes prompt caching savings accurately and enforces minimum token threshold', () => {
    const gpt4o = getModelById('gpt-4o')!;
    // 60% of 3000 tokens = 1800 repeated tokens (>= 1024 threshold on GPT-4o)
    const eligibleWorkload = makeWorkload({
      avgInputTokens: 3000,
      avgOutputTokens: 200,
      repeatedPrefixPct: 60,
    });
    const base = calculateBaseModelMonthlyCost(gpt4o, 100_000, 3000, 200);
    const cachingOk = calculatePromptCachingOnModel(
      gpt4o,
      eligibleWorkload,
      base.inputCost,
      base.outputCost
    );
    expect(cachingOk.cachingSavings).toBeGreaterThan(0);
    expect(cachingOk.afterCachingCost).toBeLessThan(base.totalCost);

    // 20% of 1000 tokens = 200 repeated tokens (< 1024 threshold) -> must be 0 caching savings
    const belowThreshold = makeWorkload({
      avgInputTokens: 1000,
      avgOutputTokens: 200,
      repeatedPrefixPct: 20,
    });
    const baseSmall = calculateBaseModelMonthlyCost(gpt4o, 100_000, 1000, 200);
    const cachingBlocked = calculatePromptCachingOnModel(
      gpt4o,
      belowThreshold,
      baseSmall.inputCost,
      baseSmall.outputCost
    );
    expect(cachingBlocked.cachingSavings).toBe(0);
    expect(cachingBlocked.ineligibleReason).toContain('minimum cache threshold');
  });

  it('4. calculates batch pricing savings only on batch-eligible models and excludes DeepSeek/Groq', () => {
    const openaiBatch = runCostOptimizationEngine(
      [
        makeWorkload({
          qualityRequirement: 'must_stay_frontier',
          batchEligiblePct: 100,
        }),
      ],
      { routingSimplePct: 0 }
    );
    // On cheapest frontier model (Mistral Large $0.70/$2.10, 50% batch discount)
    expect(openaiBatch.leverTotals.batchProcessing).toBeCloseTo(
      openaiBatch.workloadResults[0].afterCachingCost * 0.5,
      6
    );

    const deepseekNoBatch = runCostOptimizationEngine(
      [
        makeWorkload({
          provider: 'deepseek',
          modelId: 'deepseek-v4-pro',
          qualityRequirement: 'good_enough',
          batchEligiblePct: 100,
        }),
      ],
      { routingSimplePct: 0 }
    );
    // DeepSeek Peak/Flash have batchSupported: false; if selected model is DeepSeek or Mistral,
    // verify batch only applies if selected model actually supports batch
    const dsSelected = deepseekNoBatch.workloadResults[0].selectedModel;
    if (!dsSelected.batchSupported) {
      expect(deepseekNoBatch.leverTotals.batchProcessing).toBe(0);
    } else {
      expect(deepseekNoBatch.leverTotals.batchProcessing).toBeGreaterThan(0);
    }
  });

  it('5. prevents double-counting across sequential downgrade, caching, batch, and routing levers', () => {
    const report = runCostOptimizationEngine(
      [
        makeWorkload({
          provider: 'anthropic',
          modelId: 'claude-opus-5-5',
          requestsPerMonth: 200_000,
          avgInputTokens: 4000,
          avgOutputTokens: 600,
          qualityRequirement: 'good_enough',
          repeatedPrefixPct: 50,
          batchEligiblePct: 40,
        }),
      ],
      { routingSimplePct: 70 }
    );

    const r = report.workloadResults[0];
    const sumOfLevers =
      r.downgradeSavings + r.cachingSavings + r.batchSavings + r.routingSavings;

    // Exact waterfall identity: sum of individual levers equals total reduction (baseline - optimized)
    expect(sumOfLevers).toBeCloseTo(r.baselineMonthlyCost - r.afterRoutingCost, 6);
    expect(report.optimizedMonthlySpend).toBeGreaterThanOrEqual(0);
    expect(report.monthlySavings).toBeLessThanOrEqual(report.originalMonthlySpend);

    // Caching must NOT be computed on the replaced claude-opus-5-5 rate; it must be bounded by afterDowngradeCost
    expect(r.cachingSavings).toBeLessThan(r.afterDowngradeCost);
    // Committed capacity must be 20% of the *resulting* post-routing spend, not baseline spend
    expect(r.committedCapacitySavings).toBeCloseTo(r.afterRoutingCost * 0.2, 6);
  });

  it('6. routes only non-batch interactive traffic in intelligent routing', () => {
    // 100% batch eligible -> 0% interactive traffic left for routing
    const allBatch = runCostOptimizationEngine(
      [
        makeWorkload({
          qualityRequirement: 'good_enough',
          batchEligiblePct: 100,
        }),
      ],
      { routingSimplePct: 70 }
    );
    expect(allBatch.leverTotals.intelligentRouting).toBe(0);

    // 50% batch eligible -> routing applies only to the remaining 50% interactive traffic
    const halfBatch = runCostOptimizationEngine(
      [
        makeWorkload({
          qualityRequirement: 'good_enough',
          batchEligiblePct: 50,
        }),
      ],
      { routingSimplePct: 70 }
    );
    const noBatch = runCostOptimizationEngine(
      [
        makeWorkload({
          qualityRequirement: 'good_enough',
          batchEligiblePct: 0,
        }),
      ],
      { routingSimplePct: 70 }
    );
    expect(halfBatch.leverTotals.intelligentRouting).toBeCloseTo(
      noBatch.leverTotals.intelligentRouting * 0.5,
      6
    );
  });

  it('7. flags high-savings (>$1,000/mo) and low-savings (<$50/mo) scenarios honestly', () => {
    const high = runCostOptimizationEngine([
      makeWorkload({
        provider: 'anthropic',
        modelId: 'claude-opus-5-5',
        requestsPerMonth: 250_000,
        avgInputTokens: 3000,
        avgOutputTokens: 600,
        qualityRequirement: 'cheapest_that_works',
      }),
    ]);
    expect(high.highSavingsScenario).toBe(true);
    expect(high.lowSavingsScenario).toBe(false);

    const low = runCostOptimizationEngine([
      makeWorkload({
        provider: 'groq',
        modelId: 'llama-3.1-8b-instant',
        requestsPerMonth: 50_000,
        avgInputTokens: 400,
        avgOutputTokens: 80,
        taskType: 'classification_extraction',
        qualityRequirement: 'cheapest_that_works',
      }),
    ]);
    expect(low.lowSavingsScenario).toBe(true);
    expect(low.highSavingsScenario).toBe(false);
    expect(low.monthlySavings).toBe(0);
  });

  it('8. rejects invalid workload inputs (negative tokens, zero requests, bad percentages, unknown model)', () => {
    expect(validateWorkloads([makeWorkload({ requestsPerMonth: 0 })]).length).toBeGreaterThan(0);
    expect(validateWorkloads([makeWorkload({ avgInputTokens: -10 })]).length).toBeGreaterThan(0);
    expect(validateWorkloads([makeWorkload({ repeatedPrefixPct: 120 })]).length).toBeGreaterThan(0);
    expect(validateWorkloads([makeWorkload({ modelId: 'nonexistent-model' })]).length).toBeGreaterThan(0);
  });
});
