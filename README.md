# TokenLedger — LLM API Cost Optimizer (by Meterline)

**TokenLedger** is a free, deterministic LLM API cost optimization platform built for developers, AI engineers, and startup founders. It audits multi-provider AI workloads across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq to uncover model right-sizing, prompt caching, 24-hour batch processing, intelligent routing, and Meterline committed-capacity savings without sacrificing required output quality.

## Deployed URL & Demo

- **Live Application:** Configured at runtime via `APP_URL` (`https://ais-pre-dsjm3ls5io6wcdvakmb6xk-197173994998.asia-northeast1.run.app`)
- **Demo Video / Screenshots:** Run locally or open the deployed URL to inspect the Hero example report preview, the Multi-Line Workload & Plain-English AI Intake builder (`/analyze`), and the Sequential Savings Waterfall results dashboard (`/report/:id`).

## Quick Start & Local Development

### Prerequisites
- Node.js `>= 22.0.0`
- npm
- A Firebase project configured via `firebase-applet-config.json` (already provisioned in this workspace)
- A `GEMINI_API_KEY` environment variable for server-side plain-English workload extraction (optional—manual workload entry works without it)

### Installation
```bash
npm install
```

### Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Server-side Gemini API key for `/api/intake` natural-language extraction (never exposed to browser bundles).
- `APP_URL`: Public origin URL used for share links and Open Graph metadata.
- `RESEND_API_KEY`: Optional Resend API key for transactional report confirmation emails.
- `RESEND_FROM_EMAIL`: Optional verified sender email address for Resend.

### Run Locally
```bash
npm run dev
```
The full-stack Express + Vite application starts on `http://localhost:3000`.

### Verify Type-Checking, Rules Lint, and Tests
```bash
npm run lint
npx eslint firestore.rules
npm test
```

### Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```

## Five Engineering & Product Decisions

1. **Sequential Optimization Pipeline Over Additive Discounts:** Adding independent percentages from model downgrade, caching, batching, and routing overstates total savings and can exceed 100%. TokenLedger computes each lever sequentially against the *remaining* eligible cost base (`Baseline -> Downgrade -> Caching on selected model -> Batch on uncached fraction -> Routing on interactive fraction -> Committed Capacity`).
2. **Gemini Reserved Strictly for Intake Parsing:** All dollar amounts, tier eligibility checks, and savings breakdowns run in pure deterministic TypeScript (`src/lib/calculator/cost-engine.ts`), never inside an LLM prompt. This eliminates financial hallucination and keeps results 100% unit-testable.
3. **Split-Collection PII Isolation in Firestore:** Shareable reports (`/public_reports/{reportId}`) forbid email/company fields at the database rules layer (`hasOnly`), forbid collection listing (`allow list: if false`), and isolate contact details in a write-only `/leads/{leadId}` collection (`allow read: if false`).
4. **Hard $5/Day Server-Side Spend Cap with Manual Fallback:** `/api/intake` tracks cumulative UTC daily token spend on disk (`DailySpendTracker`) and enforces per-IP sliding-window rate limits. If the daily budget is exhausted or `GEMINI_API_KEY` is unavailable, the analyzer preserves the user's draft and seamlessly directs them to the manual workload cards.
5. **No Login Wall Before Value:** Visitors inspect their full financial summary, waterfall chart, and top-three model alternatives before ever being asked for an email address, maximizing report completion and organic shareability.
