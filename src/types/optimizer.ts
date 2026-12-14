export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'mistral'
  | 'deepseek'
  | 'groq';

export type ModelTier = 'frontier' | 'mid_tier' | 'economical';

export type TaskType =
  | 'chat'
  | 'classification_extraction'
  | 'summarization'
  | 'code_generation'
  | 'rag_qa'
  | 'agentic_multi_step';

export type QualityRequirement =
  | 'must_stay_frontier'
  | 'good_enough'
  | 'cheapest_that_works';

export interface ModelDefinition {
  id: string;
  provider: ProviderId;
  providerName: string;
  name: string;
  tier: ModelTier;
  inputPricePer1M: number;
  outputPricePer1M: number;
  contextWindow: number;
  cachingSupported: boolean;
  cacheReadPricePer1M: number | null;
  cacheWriteMultiplier: number | null;
  cacheStoragePer1MPerHour: number | null;
  minCacheableTokens: number | null;
  cachingNotes: string;
  batchSupported: boolean;
  batchDiscountPct: number | null;
  batchNotes: string;
  pricingSourceUrl: string;
  lastVerified: string;
  supportedTasks: TaskType[];
  taskQualityTiers: Record<TaskType, ModelTier | null>;
  benchmarkNote: string;
}

export interface WorkloadInput {
  id: string;
  name: string;
  provider: ProviderId;
  modelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPct: number;
  batchEligiblePct: number;
  inferredFields?: string[];
  notes?: string;
}

export interface ModelAlternativeOption {
  model: ModelDefinition;
  estimatedMonthlyCost: number;
  monthlySavingsVsCurrent: number;
  savingsPctVsCurrent: number;
  relativePriceRatio: number;
  qualityTierForTask: ModelTier;
  keyTradeoff: string;
  recommendationReason: string;
}

export interface WorkloadOptimizationResult {
  workloadId: string;
  workloadName: string;
  currentModel: ModelDefinition;
  selectedModel: ModelDefinition;
  baselineInputCost: number;
  baselineOutputCost: number;
  baselineMonthlyCost: number;
  afterDowngradeCost: number;
  afterCachingCost: number;
  afterBatchCost: number;
  afterRoutingCost: number;
  withCommittedCapacityCost: number;
  downgradeSavings: number;
  cachingSavings: number;
  batchSavings: number;
  routingSavings: number;
  totalCoreMonthlySavings: number;
  committedCapacitySavings: number;
  savingsPct: number;
  oneSentenceExplanation: string;
  routerTargetModel: ModelDefinition | null;
  topAlternatives: ModelAlternativeOption[];
  warnings: string[];
  ineligibleReasons: string[];
}

export interface ActionableRecommendation {
  id: string;
  category:
    | 'model_downgrade'
    | 'prompt_caching'
    | 'batch_processing'
    | 'intelligent_routing'
    | 'committed_capacity';
  title: string;
  expectedMonthlyImpact: number;
  reason: string;
  workloadNames: string[];
  assumptions: string;
  supportingInfo: string;
}

export interface OptimizationOptions {
  routingSimplePct: number;
}

export interface CostOptimizationReport {
  catalogVersion: string;
  generatedAtIso: string;
  options: OptimizationOptions;
  originalMonthlySpend: number;
  optimizedMonthlySpend: number;
  spendWithCommittedCapacity: number;
  originalAnnualSpend: number;
  optimizedAnnualSpend: number;
  monthlySavings: number;
  annualSavings: number;
  savingsPercentage: number;
  committedCapacityMonthlySavings: number;
  committedCapacityAnnualSavings: number;
  leverTotals: {
    modelDowngrade: number;
    promptCaching: number;
    batchProcessing: number;
    intelligentRouting: number;
    committedCapacity: number;
  };
  highSavingsScenario: boolean;
  lowSavingsScenario: boolean;
  workloadResults: WorkloadOptimizationResult[];
  recommendations: ActionableRecommendation[];
  assumptions: string[];
  warnings: string[];
  pricingReferences: Array<{
    provider: ProviderId;
    providerName: string;
    url: string;
    lastVerified: string;
  }>;
}
