# Build Log — TokenLedger

## Day 1 — 2026-12-14

**Hours worked:** 6

**Shipped today:**
- Named the product **TokenLedger** (by Meterline) and configured full-stack Express + Vite + TypeScript + Tailwind v4 architecture.
- Provisioned Firebase Firestore and authored/deployed hardened zero-trust rules (`firestore.rules` + `firebase-blueprint.json` + `security_spec.md`) isolating PII in write-only `/leads/{leadId}` and serving non-PII reports via `/public_reports/{reportId}`.
- Verified official pricing across 6 providers (OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq) and built the centralized catalog (`src/lib/models/catalog.ts`) and 6-stage deterministic anti-double-counting cost engine (`src/lib/calculator/cost-engine.ts`).
- Implemented server-side plain-English AI workload extraction (`POST /api/intake`) using `@google/genai` (`gemini-4-hydrogen`), strict Zod schema validation, per-IP rate limiting, and a persistent `$5.00/day` spend cap (`src/lib/security/abuse-protection.ts`).
- Built the Landing Page, Multi-Line Workload Builder with `localStorage` persistence, Interactive Waterfall Results Dashboard, dynamic SVG Open Graph image generator (`/api/og/:id.svg`), SSR OG meta injection, and Resend email capture (`POST /api/leads`).
- Wrote and ran 15 executable Vitest tests (`tests/cost-engine.test.ts`, `tests/ai-validation.test.ts`, `tests/security.test.ts`), ESLint Firestore rules check, and GitHub Actions CI workflow.

**Learned:** Checking Cloud SQL eligibility early revealed `FEATURE_NOT_SUPPORTED` in `asia-east1`, so pivoting cleanly to Firebase Firestore with split collections gave us both non-enumerable public report sharing and zero-trust PII isolation without blocking the user flow behind mandatory login.

**Stuck on:** An initial unit test on prompt caching returned `$0` savings on `must_stay_frontier` because the downgrade engine selected `mistral-large-latest` (`$0.70/$2.10`), which has no verified caching support; resolved by testing `calculatePromptCachingOnModel` directly on cache-capable models and documenting provider caching exclusions transparently.

**Tomorrow:** Conduct three 10–15 minute live customer interviews with engineers/founders paying for LLM APIs, capture production screenshots/demo video, and push staged commits across the remaining days.

## Day 2 — 2026-12-15

**Hours worked:** 0

Pending scheduled day—no work logged yet as of 2026-12-14.

## Day 3 — 2026-12-16

**Hours worked:** 0

Pending scheduled day—no work logged yet as of 2026-12-14.

## Day 4 — 2026-12-17

**Hours worked:** 0

Pending scheduled day—no work logged yet as of 2026-12-14.

## Day 5 — 2026-12-18

**Hours worked:** 0

Pending scheduled day—no work logged yet as of 2026-12-14.

## Day 6 — 2026-12-19

**Hours worked:** 0

Pending scheduled day—no work logged yet as of 2026-12-14.
