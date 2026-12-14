import { getModelById } from '../models/catalog';
import { DEFAULT_ROUTING_SIMPLE_PCT } from '../calculator/cost-engine';
import type { WorkloadInput } from '../../types/optimizer';

const STORAGE_KEY = 'tokenledger_workloads_v1';
const THEME_KEY = 'tokenledger_theme_v1';

interface PersistedAnalyzerState {
  version: number;
  workloads: WorkloadInput[];
  routingSimplePct: number;
  naturalLanguageDraft: string;
}

export function createEmptyWorkload(index = 1): WorkloadInput {
  return {
    id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `Workload ${index}`,
    provider: 'openai',
    modelId: 'gpt-4o',
    requestsPerMonth: 25000,
    avgInputTokens: 1200,
    avgOutputTokens: 350,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 40,
    batchEligiblePct: 0,
  };
}

export const SAMPLE_WORKLOADS: WorkloadInput[] = [
  {
    id: 'sample_support_bot',
    name: 'Customer Support Chatbot',
    provider: 'openai',
    modelId: 'gpt-4o',
    requestsPerMonth: 120_000,
    avgInputTokens: 2400,
    avgOutputTokens: 420,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 65,
    batchEligiblePct: 0,
  },
  {
    id: 'sample_ticket_triage',
    name: 'Nightly Ticket Classification',
    provider: 'anthropic',
    modelId: 'claude-sonnet-5-5',
    requestsPerMonth: 450_000,
    avgInputTokens: 900,
    avgOutputTokens: 120,
    taskType: 'classification_extraction',
    qualityRequirement: 'cheapest_that_works',
    repeatedPrefixPct: 35,
    batchEligiblePct: 100,
  },
  {
    id: 'sample_code_assistant',
    name: 'PR Code Review Assistant',
    provider: 'anthropic',
    modelId: 'claude-opus-5-5',
    requestsPerMonth: 35_000,
    avgInputTokens: 4500,
    avgOutputTokens: 850,
    taskType: 'code_generation',
    qualityRequirement: 'must_stay_frontier',
    repeatedPrefixPct: 50,
    batchEligiblePct: 20,
  },
];

export const SAMPLE_LOW_SAVINGS_WORKLOADS: WorkloadInput[] = [
  {
    id: 'sample_optimized_triage',
    name: 'High-Volume Tagging Pipeline',
    provider: 'groq',
    modelId: 'llama-3.1-8b-instant',
    requestsPerMonth: 150_000,
    avgInputTokens: 450,
    avgOutputTokens: 60,
    taskType: 'classification_extraction',
    qualityRequirement: 'cheapest_that_works',
    repeatedPrefixPct: 0,
    batchEligiblePct: 0,
  },
];

export function loadPersistedAnalyzerState(): PersistedAnalyzerState {
  const fallback: PersistedAnalyzerState = {
    version: 1,
    workloads: [],
    routingSimplePct: DEFAULT_ROUTING_SIMPLE_PCT,
    naturalLanguageDraft: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedAnalyzerState>;
    if (parsed.version !== 1 || !Array.isArray(parsed.workloads)) {
      return fallback;
    }
    const sanitizedWorkloads = parsed.workloads.filter(
      (w) => w && typeof w.id === 'string' && getModelById(w.modelId)
    );
    return {
      version: 1,
      workloads: sanitizedWorkloads,
      routingSimplePct:
        typeof parsed.routingSimplePct === 'number' &&
        parsed.routingSimplePct >= 0 &&
        parsed.routingSimplePct <= 90
          ? parsed.routingSimplePct
          : DEFAULT_ROUTING_SIMPLE_PCT,
      naturalLanguageDraft:
        typeof parsed.naturalLanguageDraft === 'string'
          ? parsed.naturalLanguageDraft.slice(0, 2500)
          : '',
    };
  } catch {
    return fallback;
  }
}

export function savePersistedAnalyzerState(state: Omit<PersistedAnalyzerState, 'version'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, ...state })
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function trackEvent(
  event:
    | 'landing_visit'
    | 'workload_started'
    | 'workload_added'
    | 'ai_intake_attempted'
    | 'ai_intake_success'
    | 'manual_fallback_used'
    | 'report_generated'
    | 'report_saved'
    | 'share_url_opened'
    | 'email_signup_completed'
    | 'high_savings_lead_identified'
    | 'consultation_cta_clicked'
    | 'price_alert_subscribed',
  meta?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, meta }),
  }).catch(() => {
    // Analytics must never interrupt UX
  });
}
