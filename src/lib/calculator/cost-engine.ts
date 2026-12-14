import {
  CATALOG_VERSION,
  MODEL_CATALOG,
  PROVIDERS,
  getModelById,
  isModelEligibleForQuality,
  TASK_TYPE_LABELS,
  TIER_LABELS,
} from '../models/catalog';
import type {
  ActionableRecommendation,
  CostOptimizationReport,
  ModelAlternativeOption,
  ModelDefinition,
  OptimizationOptions,
  WorkloadInput,
  WorkloadOptimizationResult,
} from '../../types/optimizer';

export const COMMITTED_CAPACITY_DISCOUNT_RATE = 0.2;
export const DEFAULT_ROUTING_SIMPLE_PCT = 70;
export const CACHE_WRITE_REFRESH_FRACTION = 0.02; // 2% cache write / 98% cache hit for active repeated prefixes
export const HOURS_PER_MONTH = 730;

export function calculateBaseModelMonthlyCost(
  model: ModelDefinition,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number
): { inputCost: number; outputCost: number; totalCost: number } {
  const inputCost =
    requestsPerMonth * (avgInputTokens / 1_000_000) * model.inputPricePer1M;
  const outputCost =
    requestsPerMonth * (avgOutputTokens / 1_000_000) * model.outputPricePer1M;
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
  };
}

interface CachingCalculation {
  afterCachingCost: number;
  cachingSavings: number;
  effectiveInputCostAfterCaching: number;
  effectiveOutputCost: number;
  cachedInputCostPortion: number;
  uncachedInputCostPortion: number;
  warning?: string;
  ineligibleReason?: string;
}

export function calculatePromptCachingOnModel(
  model: ModelDefinition,
  workload: WorkloadInput,
  baseInputCost: number,
  baseOutputCost: number
): CachingCalculation {
  const baselineTotal = baseInputCost + baseOutputCost;
  const pct = Math.max(0, Math.min(100, workload.repeatedPrefixPct));

  if (pct === 0) {
    return {
      afterCachingCost: baselineTotal,
      cachingSavings: 0,
      effectiveInputCostAfterCaching: baseInputCost,
      effectiveOutputCost: baseOutputCost,
      cachedInputCostPortion: 0,
      uncachedInputCostPortion: baseInputCost,
    };
  }

  if (!model.cachingSupported || model.cacheReadPricePer1M === null) {
    return {
      afterCachingCost: baselineTotal,
      cachingSavings: 0,
      effectiveInputCostAfterCaching: baseInputCost,
      effectiveOutputCost: baseOutputCost,
      cachedInputCostPortion: 0,
      uncachedInputCostPortion: baseInputCost,
      ineligibleReason: `${model.name}: ${model.cachingNotes}`,
    };
  }

  const repeatedTokensPerRequest = workload.avgInputTokens * (pct / 100);
  const minTokens = model.minCacheableTokens ?? 1024;
  if (repeatedTokensPerRequest < minTokens) {
    return {
      afterCachingCost: baselineTotal,
      cachingSavings: 0,
      effectiveInputCostAfterCaching: baseInputCost,
      effectiveOutputCost: baseOutputCost,
      cachedInputCostPortion: 0,
      uncachedInputCostPortion: baseInputCost,
      ineligibleReason: `${model.name}: Repeated prefix (~${Math.round(repeatedTokensPerRequest)} tokens) is below the ${minTokens.toLocaleString()}-token minimum cache threshold.`,
    };
  }

  const repeatedFraction = pct / 100;
  const uncachedInputCostPortion = baseInputCost * (1 - repeatedFraction);
  const repeatedBaseCost = baseInputCost * repeatedFraction;

  const totalRepeatedTokensMillions =
    (workload.requestsPerMonth * repeatedTokensPerRequest) / 1_000_000;

  const writeMultiplier = model.cacheWriteMultiplier ?? 1.0;
  const writePricePer1M = model.inputPricePer1M * writeMultiplier;
  const readPricePer1M = model.cacheReadPricePer1M;

  const writeCost =
    totalRepeatedTokensMillions * CACHE_WRITE_REFRESH_FRACTION * writePricePer1M;
  const readCost =
    totalRepeatedTokensMillions * (1 - CACHE_WRITE_REFRESH_FRACTION) * readPricePer1M;

  // Explicit cache storage fee (e.g., Google Gemini context caching)
  const storageCost =
    model.cacheStoragePer1MPerHour && model.cacheStoragePer1MPerHour > 0
      ? (repeatedTokensPerRequest / 1_000_000) *
        HOURS_PER_MONTH *
        model.cacheStoragePer1MPerHour
      : 0;

  const actualCachedCost = writeCost + readCost + storageCost;

  if (actualCachedCost >= repeatedBaseCost) {
    return {
      afterCachingCost: baselineTotal,
      cachingSavings: 0,
      effectiveInputCostAfterCaching: baseInputCost,
      effectiveOutputCost: baseOutputCost,
      cachedInputCostPortion: 0,
      uncachedInputCostPortion: baseInputCost,
      warning: `${model.name}: Cache write/storage cost exceeds read savings at ${workload.requestsPerMonth.toLocaleString()} requests/mo; caching omitted.`,
    };
  }

  const cachingSavings = repeatedBaseCost - actualCachedCost;
  const effectiveInputCostAfterCaching = uncachedInputCostPortion + actualCachedCost;

  return {
    afterCachingCost: effectiveInputCostAfterCaching + baseOutputCost,
    cachingSavings,
    effectiveInputCostAfterCaching,
    effectiveOutputCost: baseOutputCost,
    cachedInputCostPortion: actualCachedCost,
    uncachedInputCostPortion,
  };
}

export function calculateBatchSavingsOnRemaining(
  model: ModelDefinition,
  workload: WorkloadInput,
  uncachedInputCost: number,
  outputCost: number,
  cachedInputCostPortion: number
): {
  afterBatchCost: number;
  batchSavings: number;
  ineligibleReason?: string;
} {
  const currentTotal = uncachedInputCost + outputCost + cachedInputCostPortion;
  const batchPct = Math.max(0, Math.min(100, workload.batchEligiblePct));

  if (batchPct === 0) {
    return { afterBatchCost: currentTotal, batchSavings: 0 };
  }

  if (!model.batchSupported || !model.batchDiscountPct) {
    return {
      afterBatchCost: currentTotal,
      batchSavings: 0,
      ineligibleReason: `${model.name}: ${model.batchNotes}`,
    };
  }

  // Anti-double-counting: Batch discount applies only to the non-cached cost portion
  // (uncached input + output) of the batch-eligible traffic fraction.
  const batchFraction = batchPct / 100;
  const discountRate = model.batchDiscountPct / 100;
  const eligibleCostBase = (uncachedInputCost + outputCost) * batchFraction;
  const batchSavings = eligibleCostBase * discountRate;

  return {
    afterBatchCost: currentTotal - batchSavings,
    batchSavings,
  };
}

export function evaluateIntelligentRouting(
  selectedModel: ModelDefinition,
  workload: WorkloadInput,
  afterBatchCost: number,
  routingSimplePct: number
): {
  afterRoutingCost: number;
  routingSavings: number;
  routerTargetModel: ModelDefinition | null;
  ineligibleReason?: string;
} {
  const clampedSplit = Math.max(0, Math.min(90, routingSimplePct));
  const batchFraction = Math.max(0, Math.min(100, workload.batchEligiblePct)) / 100;
  const interactiveFraction = 1 - batchFraction;

  if (clampedSplit === 0 || interactiveFraction <= 0) {
    return {
      afterRoutingCost: afterBatchCost,
      routingSavings: 0,
      routerTargetModel: null,
      ineligibleReason:
        interactiveFraction <= 0
          ? `${workload.name}: 100% of requests are routed to batch processing; real-time intelligent routing has no remaining interactive traffic.`
          : undefined,
    };
  }

  if (workload.qualityRequirement === 'must_stay_frontier') {
    return {
      afterRoutingCost: afterBatchCost,
      routingSavings: 0,
      routerTargetModel: null,
      ineligibleReason: `${workload.name}: Quality requirement is "Must stay frontier", so simple requests are not routed to smaller non-frontier models.`,
    };
  }

  const selectedTierForTask = selectedModel.taskQualityTiers[workload.taskType];
  if (selectedTierForTask === 'economical') {
    return {
      afterRoutingCost: afterBatchCost,
      routingSavings: 0,
      routerTargetModel: null,
    };
  }

  // Find cheapest economical model supported for this task type (even if current requirement was good_enough,
  // intelligent routing specifically routes the *simple* subset to an economical model while keeping complex traffic on selectedModel)
  const economicalCandidates = MODEL_CATALOG.filter(
    (m) => m.taskQualityTiers[workload.taskType] !== null && m.id !== selectedModel.id
  )
    .map((model) => {
      const base = calculateBaseModelMonthlyCost(
        model,
        workload.requestsPerMonth,
        workload.avgInputTokens,
        workload.avgOutputTokens
      );
      const cached = calculatePromptCachingOnModel(
        model,
        workload,
        base.inputCost,
        base.outputCost
      );
      return { model, fullMonthCost: cached.afterCachingCost };
    })
    .sort((a, b) => a.fullMonthCost - b.fullMonthCost);

  const cheapestCandidate = economicalCandidates[0];
  if (!cheapestCandidate) {
    return {
      afterRoutingCost: afterBatchCost,
      routingSavings: 0,
      routerTargetModel: null,
    };
  }

  // Interactive fraction cost on selectedModel (already post-caching, no batch discount on interactive slice)
  const selectedBase = calculateBaseModelMonthlyCost(
    selectedModel,
    workload.requestsPerMonth,
    workload.avgInputTokens,
    workload.avgOutputTokens
  );
  const selectedPostCache = calculatePromptCachingOnModel(
    selectedModel,
    workload,
    selectedBase.inputCost,
    selectedBase.outputCost
  );

  const interactiveCostOnSelected = selectedPostCache.afterCachingCost * interactiveFraction;
  const interactiveCostOnRouterTarget = cheapestCandidate.fullMonthCost * interactiveFraction;

  if (interactiveCostOnRouterTarget >= interactiveCostOnSelected) {
    return {
      afterRoutingCost: afterBatchCost,
      routingSavings: 0,
      routerTargetModel: null,
    };
  }

  const routedFractionOfInteractive = clampedSplit / 100;
  const routingSavings =
    (interactiveCostOnSelected - interactiveCostOnRouterTarget) * routedFractionOfInteractive;

  return {
    afterRoutingCost: Math.max(0, afterBatchCost - routingSavings),
    routingSavings,
    routerTargetModel: cheapestCandidate.model,
  };
}

function buildTopAlternatives(
  workload: WorkloadInput,
  currentModel: ModelDefinition,
  baselineMonthlyCost: number
): ModelAlternativeOption[] {
  const eligible = MODEL_CATALOG.filter((m) =>
    isModelEligibleForQuality(m, workload.taskType, workload.qualityRequirement)
  );

  const scored = eligible
    .map((model) => {
      const base = calculateBaseModelMonthlyCost(
        model,
        workload.requestsPerMonth,
        workload.avgInputTokens,
        workload.avgOutputTokens
      );
      const savings = baselineMonthlyCost - base.totalCost;
      const savingsPct =
        baselineMonthlyCost > 0 ? (savings / baselineMonthlyCost) * 100 : 0;
      const ratio =
        baselineMonthlyCost > 0 ? base.totalCost / baselineMonthlyCost : 1;
      const qualityTierForTask =
        model.taskQualityTiers[workload.taskType] ?? model.tier;

      let keyTradeoff = model.benchmarkNote;
      if (model.id === currentModel.id) {
        keyTradeoff = 'Current production baseline with zero migration effort.';
      } else if (qualityTierForTask === 'economical') {
        keyTradeoff = 'Lowest token cost; validate edge-case prompt fidelity before cutover.';
      } else if (qualityTierForTask === 'mid_tier') {
        keyTradeoff = 'Strong quality/cost balance; minor prompt tuning may be needed for complex edge cases.';
      } else {
        keyTradeoff = 'Frontier capability preserved with lower list pricing or stronger caching economics.';
      }

      const reason =
        model.id === currentModel.id
          ? `Current model (${model.providerName}) — $${base.totalCost.toFixed(2)}/mo baseline.`
          : savings > 0
            ? `Satisfies "${workload.qualityRequirement.replace(/_/g, ' ')}" for ${TASK_TYPE_LABELS[workload.taskType]} while cutting base list spend by ${savingsPct.toFixed(1)}%.`
            : `Eligible ${TIER_LABELS[qualityTierForTask].toLowerCase()} option (${model.providerName}) priced higher than current baseline.`;

      return {
        model,
        estimatedMonthlyCost: base.totalCost,
        monthlySavingsVsCurrent: savings,
        savingsPctVsCurrent: savingsPct,
        relativePriceRatio: ratio,
        qualityTierForTask,
        keyTradeoff,
        recommendationReason: reason,
      };
    })
    .sort((a, b) => a.estimatedMonthlyCost - b.estimatedMonthlyCost);

  return scored.slice(0, 3);
}

export function validateWorkloads(workloads: WorkloadInput[]): string[] {
  const errors: string[] = [];
  if (!workloads || workloads.length === 0) {
    errors.push('Add at least one LLM workload to calculate costs.');
    return errors;
  }
  workloads.forEach((w, idx) => {
    const label = w.name.trim() || `Workload #${idx + 1}`;
    const model = getModelById(w.modelId);
    if (!model || model.provider !== w.provider) {
      errors.push(`${label}: Select a valid provider and model.`);
    }
    if (!Number.isInteger(w.requestsPerMonth) || w.requestsPerMonth <= 0) {
      errors.push(`${label}: Monthly requests must be a positive integer.`);
    }
    if (!Number.isFinite(w.avgInputTokens) || w.avgInputTokens < 0) {
      errors.push(`${label}: Average input tokens cannot be negative.`);
    }
    if (!Number.isFinite(w.avgOutputTokens) || w.avgOutputTokens < 0) {
      errors.push(`${label}: Average output tokens cannot be negative.`);
    }
    if (w.avgInputTokens === 0 && w.avgOutputTokens === 0) {
      errors.push(`${label}: Provide non-zero input or output tokens.`);
    }
    if (
      !Number.isFinite(w.repeatedPrefixPct) ||
      w.repeatedPrefixPct < 0 ||
      w.repeatedPrefixPct > 100
    ) {
      errors.push(`${label}: Repeated input prefix percentage must be between 0 and 100.`);
    }
    if (
      !Number.isFinite(w.batchEligiblePct) ||
      w.batchEligiblePct < 0 ||
      w.batchEligiblePct > 100
    ) {
      errors.push(`${label}: Batch-eligible percentage must be between 0 and 100.`);
    }
  });
  return errors;
}

export function runCostOptimizationEngine(
  workloads: WorkloadInput[],
  options: OptimizationOptions = { routingSimplePct: DEFAULT_ROUTING_SIMPLE_PCT }
): CostOptimizationReport {
  const validationErrors = validateWorkloads(workloads);
  if (validationErrors.length > 0) {
    throw new Error(validationErrors[0]);
  }

  const routingSimplePct = Math.max(
    0,
    Math.min(90, Number.isFinite(options.routingSimplePct) ? options.routingSimplePct : DEFAULT_ROUTING_SIMPLE_PCT)
  );

  const workloadResults: WorkloadOptimizationResult[] = [];
  const allWarnings: string[] = [];

  for (const workload of workloads) {
    const currentModel = getModelById(workload.modelId)!;
    const warnings: string[] = [];
    const ineligibleReasons: string[] = [];

    // STAGE 1: Baseline expenditure
    const baseline = calculateBaseModelMonthlyCost(
      currentModel,
      workload.requestsPerMonth,
      workload.avgInputTokens,
      workload.avgOutputTokens
    );

    // STAGE 2: Model Downgrade (must satisfy documented task quality tier)
    const eligibleModels = MODEL_CATALOG.filter((m) =>
      isModelEligibleForQuality(m, workload.taskType, workload.qualityRequirement)
    );

    let selectedModel = currentModel;
    let afterDowngradeBase = baseline;

    for (const candidate of eligibleModels) {
      const candidateCost = calculateBaseModelMonthlyCost(
        candidate,
        workload.requestsPerMonth,
        workload.avgInputTokens,
        workload.avgOutputTokens
      );
      if (candidateCost.totalCost < afterDowngradeBase.totalCost) {
        selectedModel = candidate;
        afterDowngradeBase = candidateCost;
      }
    }

    const downgradeSavings = Math.max(
      0,
      baseline.totalCost - afterDowngradeBase.totalCost
    );

    if (
      selectedModel.id === currentModel.id &&
      workload.qualityRequirement === 'must_stay_frontier'
    ) {
      ineligibleReasons.push(
        `${workload.name}: Kept on ${currentModel.name} because quality is set to "Must stay frontier" and no cheaper frontier model lowers base spend.`
      );
    }

    // STAGE 3: Prompt Caching on the *selected* model (never on the replaced model!)
    const caching = calculatePromptCachingOnModel(
      selectedModel,
      workload,
      afterDowngradeBase.inputCost,
      afterDowngradeBase.outputCost
    );
    if (caching.warning) warnings.push(caching.warning);
    if (caching.ineligibleReason) ineligibleReasons.push(caching.ineligibleReason);

    // STAGE 4: Batch Pricing on remaining non-cached cost base for batch-eligible traffic
    const batch = calculateBatchSavingsOnRemaining(
      selectedModel,
      workload,
      caching.uncachedInputCostPortion,
      caching.effectiveOutputCost,
      caching.cachedInputCostPortion
    );
    if (batch.ineligibleReason) ineligibleReasons.push(batch.ineligibleReason);

    // STAGE 5: Intelligent Routing on remaining interactive (non-batch) traffic
    const routing = evaluateIntelligentRouting(
      selectedModel,
      workload,
      batch.afterBatchCost,
      routingSimplePct
    );
    if (routing.ineligibleReason) ineligibleReasons.push(routing.ineligibleReason);

    // STAGE 6: Meterline Committed-Capacity Discount (20% off resulting applicable spend)
    const committedCapacitySavings =
      routing.afterRoutingCost * COMMITTED_CAPACITY_DISCOUNT_RATE;
    const withCommittedCapacityCost =
      routing.afterRoutingCost - committedCapacitySavings;

    const totalCoreMonthlySavings =
      downgradeSavings +
      caching.cachingSavings +
      batch.batchSavings +
      routing.routingSavings;

    const savingsPct =
      baseline.totalCost > 0
        ? (totalCoreMonthlySavings / baseline.totalCost) * 100
        : 0;

    const topAlternatives = buildTopAlternatives(
      workload,
      currentModel,
      baseline.totalCost
    );

    const parts: string[] = [];
    if (downgradeSavings > 0) {
      parts.push(`switching to ${selectedModel.name}`);
    }
    if (caching.cachingSavings > 0) {
      parts.push(`enabling prompt caching (${workload.repeatedPrefixPct}% prefix)`);
    }
    if (batch.batchSavings > 0) {
      parts.push(`moving ${workload.batchEligiblePct}% of volume to batch API`);
    }
    if (routing.routingSavings > 0 && routing.routerTargetModel) {
      parts.push(
        `routing ${routingSimplePct}% of simple interactive calls to ${routing.routerTargetModel.name}`
      );
    }

    const oneSentenceExplanation =
      parts.length > 0
        ? `Save $${totalCoreMonthlySavings.toFixed(2)}/mo (${savingsPct.toFixed(1)}%) by ${parts.join(', ')}.`
        : `${currentModel.name} is already cost-optimal for your quality and latency constraints.`;

    allWarnings.push(...warnings);

    workloadResults.push({
      workloadId: workload.id,
      workloadName: workload.name,
      currentModel,
      selectedModel,
      baselineInputCost: baseline.inputCost,
      baselineOutputCost: baseline.outputCost,
      baselineMonthlyCost: baseline.totalCost,
      afterDowngradeCost: afterDowngradeBase.totalCost,
      afterCachingCost: caching.afterCachingCost,
      afterBatchCost: batch.afterBatchCost,
      afterRoutingCost: routing.afterRoutingCost,
      withCommittedCapacityCost,
      downgradeSavings,
      cachingSavings: caching.cachingSavings,
      batchSavings: batch.batchSavings,
      routingSavings: routing.routingSavings,
      totalCoreMonthlySavings,
      committedCapacitySavings,
      savingsPct,
      oneSentenceExplanation,
      routerTargetModel: routing.routerTargetModel,
      topAlternatives,
      warnings,
      ineligibleReasons,
    });
  }

  const originalMonthlySpend = workloadResults.reduce(
    (sum, r) => sum + r.baselineMonthlyCost,
    0
  );
  const optimizedMonthlySpend = workloadResults.reduce(
    (sum, r) => sum + r.afterRoutingCost,
    0
  );
  const spendWithCommittedCapacity = workloadResults.reduce(
    (sum, r) => sum + r.withCommittedCapacityCost,
    0
  );

  const leverTotals = {
    modelDowngrade: workloadResults.reduce((s, r) => s + r.downgradeSavings, 0),
    promptCaching: workloadResults.reduce((s, r) => s + r.cachingSavings, 0),
    batchProcessing: workloadResults.reduce((s, r) => s + r.batchSavings, 0),
    intelligentRouting: workloadResults.reduce((s, r) => s + r.routingSavings, 0),
    committedCapacity: workloadResults.reduce(
      (s, r) => s + r.committedCapacitySavings,
      0
    ),
  };

  const monthlySavings = Math.max(0, originalMonthlySpend - optimizedMonthlySpend);
  const annualSavings = monthlySavings * 12;
  const savingsPercentage =
    originalMonthlySpend > 0 ? (monthlySavings / originalMonthlySpend) * 100 : 0;

  const committedCapacityMonthlySavings = leverTotals.committedCapacity;
  const committedCapacityAnnualSavings = committedCapacityMonthlySavings * 12;

  const recommendations = buildActionableRecommendations(
    workloadResults,
    leverTotals,
    routingSimplePct
  );

  const usedProviders = Array.from(
    new Set(
      workloadResults.flatMap((r) => [
        r.currentModel.provider,
        r.selectedModel.provider,
        ...(r.routerTargetModel ? [r.routerTargetModel.provider] : []),
      ])
    )
  );

  const pricingReferences = usedProviders.map((p) => ({
    provider: p,
    providerName: PROVIDERS[p].name,
    url: PROVIDERS[p].pricingUrl,
    lastVerified: PROVIDERS[p].lastVerified,
  }));

  const highSavingsScenario = monthlySavings > 1000;
  const lowSavingsScenario = monthlySavings < 50;

  return {
    catalogVersion: CATALOG_VERSION,
    generatedAtIso: new Date().toISOString(),
    options: { routingSimplePct },
    originalMonthlySpend,
    optimizedMonthlySpend,
    spendWithCommittedCapacity,
    originalAnnualSpend: originalMonthlySpend * 12,
    optimizedAnnualSpend: optimizedMonthlySpend * 12,
    monthlySavings,
    annualSavings,
    savingsPercentage,
    committedCapacityMonthlySavings,
    committedCapacityAnnualSavings,
    leverTotals,
    highSavingsScenario,
    lowSavingsScenario,
    workloadResults,
    recommendations,
    assumptions: [
      'Sequential optimization order prevents double-counting: (1) Baseline -> (2) Model Downgrade -> (3) Prompt Caching on selected model -> (4) Batch Pricing on uncached batch-eligible fraction -> (5) Intelligent Routing on remaining interactive traffic -> (6) Committed Capacity on resulting spend.',
      `Prompt caching assumes ${Math.round((1 - CACHE_WRITE_REFRESH_FRACTION) * 100)}% cache read hit rate and ${Math.round(CACHE_WRITE_REFRESH_FRACTION * 100)}% cache write refresh overhead where applicable.`,
      `Intelligent routing assumes ${routingSimplePct}% of non-batch interactive traffic can be routed to an economical model while ${100 - routingSimplePct}% stays on the selected model; verify output quality with an offline eval before rollout.`,
      'Illustrative assumption: Meterline committed capacity is modeled as 20% below applicable list pricing.',
    ],
    warnings: Array.from(new Set(allWarnings)),
    pricingReferences,
  };
}

function buildActionableRecommendations(
  results: WorkloadOptimizationResult[],
  leverTotals: CostOptimizationReport['leverTotals'],
  routingSimplePct: number
): ActionableRecommendation[] {
  const recs: ActionableRecommendation[] = [];

  const downgraded = results.filter((r) => r.downgradeSavings > 0.01);
  if (downgraded.length > 0) {
    recs.push({
      id: 'rec-downgrade',
      category: 'model_downgrade',
      title: 'Right-size models to match task quality tiers',
      expectedMonthlyImpact: leverTotals.modelDowngrade,
      reason:
        'Frontier models are currently running tasks where documented mid-tier or economical models meet your stated quality threshold.',
      workloadNames: downgraded.map(
        (r) => `${r.workloadName} (${r.currentModel.name} -> ${r.selectedModel.name})`
      ),
      assumptions:
        'Only models satisfying your selected quality floor in MODEL_TIERS.md are recommended.',
      supportingInfo:
        'Run a 50-example golden eval set on the recommended model before switching production traffic.',
    });
  }

  const cached = results.filter((r) => r.cachingSavings > 0.01);
  if (cached.length > 0) {
    recs.push({
      id: 'rec-caching',
      category: 'prompt_caching',
      title: 'Enable prompt caching for repeated system prefixes',
      expectedMonthlyImpact: leverTotals.promptCaching,
      reason:
        'Repeated system instructions, tool schemas, and few-shot templates qualify for 50%–95% cached-read input discounts.',
      workloadNames: cached.map((r) => `${r.workloadName} (${r.selectedModel.name})`),
      assumptions:
        'Assumes static prefixes exceed the provider minimum cacheable token count and achieve a 98% hit rate.',
      supportingInfo:
        'Place static instructions at the top of the prompt and keep dynamic user variables at the end.',
    });
  }

  const batched = results.filter((r) => r.batchSavings > 0.01);
  if (batched.length > 0) {
    recs.push({
      id: 'rec-batch',
      category: 'batch_processing',
      title: 'Shift asynchronous workloads to 24-hour Batch APIs',
      expectedMonthlyImpact: leverTotals.batchProcessing,
      reason:
        'Offline classification, summarization, and nightly enrichment jobs do not require synchronous latency and qualify for 50% batch discounts.',
      workloadNames: batched.map((r) => r.workloadName),
      assumptions:
        'Batch discount applies only to uncached input and output tokens on batch-eligible request share.',
      supportingInfo:
        'Supported natively via OpenAI Batch API, Anthropic Message Batches, Google Batch, and Mistral Batch.',
    });
  }

  const routed = results.filter((r) => r.routingSavings > 0.01);
  if (routed.length > 0) {
    recs.push({
      id: 'rec-routing',
      category: 'intelligent_routing',
      title: 'Deploy complexity-based intelligent model routing',
      expectedMonthlyImpact: leverTotals.intelligentRouting,
      reason:
        'A lightweight classifier or gateway can divert straightforward interactive prompts to economical models while escalating hard queries.',
      workloadNames: routed.map(
        (r) =>
          `${r.workloadName} (${routingSimplePct}% -> ${r.routerTargetModel?.name ?? 'economical tier'})`
      ),
      assumptions: `Assumes ${routingSimplePct}% of real-time interactive requests are simple enough for an economical tier; requires quality monitoring.`,
      supportingInfo:
        'Meterline Routing Gateway automates confidence-based fallback and latency thresholds.',
    });
  }

  if (leverTotals.committedCapacity > 0.01) {
    recs.push({
      id: 'rec-committed',
      category: 'committed_capacity',
      title: 'Layer Meterline committed-use API capacity',
      expectedMonthlyImpact: leverTotals.committedCapacity,
      reason:
        'After model right-sizing, caching, batching, and routing, committed-capacity reservations capture an additional 20% below list pricing.',
      workloadNames: results.map((r) => r.workloadName),
      assumptions:
        'Illustrative assumption: Meterline committed capacity is modeled as 20% below applicable list pricing.',
      supportingInfo:
        'Best suited for predictable monthly token volumes above $1,000/month in combined API spend.',
    });
  }

  return recs;
}
