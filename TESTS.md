# Automated Tests Documentation

TokenLedger includes **15 executable automated unit tests** across three Vitest suites, plus ESLint validation for Firestore security rules and TypeScript static type checking.

## Running All Checks

```bash
npm test                     # Runs all 15 Vitest unit tests
npm run lint                 # Runs TypeScript compiler check (tsc --noEmit)
npx eslint firestore.rules   # Lints Firestore rules via @firebase/eslint-plugin-security-rules
```

## Test Inventory

### 1. `tests/cost-engine.test.ts` (8 tests)
Covers deterministic math, quality tier gating, caching thresholds, batch exclusions, anti-double-counting, routing splits, and scenario bounds:
1. **Baseline input/output expenditure:** Verifies exact conversion of per-1M token rates (`$2.50 / $10.00` on `gpt-4o`) to monthly dollar costs.
2. **Model downgrade quality gating:** Verifies `must_stay_frontier` blocks non-frontier downgrades, `good_enough` permits mid-tier models, and `cheapest_that_works` selects economical tiers.
3. **Prompt caching & minimum token guard:** Verifies caching discounts apply when repeated prefixes meet provider minimums (`>= 1,024` tokens) and return `$0` with an explicit reason when below threshold.
4. **Batch pricing & provider exclusions:** Verifies 50% batch discounts apply on batch-capable providers while excluding DeepSeek/Groq where Batch API SKUs are unavailable.
5. **Anti-double-counting waterfall identity:** Proves `downgradeSavings + cachingSavings + batchSavings + routingSavings === baselineMonthlyCost - afterRoutingCost` with zero overlapping discounts, caching computed strictly on the *selected* model, and committed capacity computed on post-routing spend.
6. **Intelligent routing on interactive volume only:** Proves 100% batch traffic yields `$0` routing savings and 50% batch traffic yields exactly half the routing savings of 0% batch traffic.
7. **High-savings & low-savings flags:** Verifies `highSavingsScenario` triggers above `$1,000/mo` and `lowSavingsScenario` triggers below `$50/mo` without exaggerating savings.
8. **Workload validation:** Rejects zero/negative request counts, negative token counts, percentages outside `0–100`, and unknown model IDs.

### 2. `tests/ai-validation.test.ts` (4 tests)
Covers strict schema validation of `/api/intake` LLM JSON outputs (`validateAndParseIntakeJson`):
1. **Valid structured payload:** Parses valid JSON and preserves `inferredFields` metadata on mapped workloads.
2. **Malformed JSON rejection:** Rejects non-JSON or truncated model output with a clear fallback error.
3. **Schema boundary rejection:** Rejects negative request counts, negative tokens, and out-of-range percentages (`>100%`).
4. **Catalog & provider mismatch rejection:** Rejects fabricated model IDs (`gpt-99-ultra`) and mismatched provider/model pairs (`anthropic` + `gpt-4o`).

### 3. `tests/security.test.ts` (3 tests)
Covers server-side abuse protection and transactional email sanitization:
1. **Per-IP rate limiting:** Verifies `SlidingWindowRateLimiter` blocks excess requests within the window and resets once the window expires.
2. **Hard $5.00 daily LLM spend cap:** Verifies `DailySpendTracker` blocks new reservations once cumulative daily spend reaches `$5.00` and resets on UTC midnight rollover.
3. **HTML escaping in email templates:** Verifies `buildReportEmailHtml` escapes `<script>` and HTML injection payloads safely.
