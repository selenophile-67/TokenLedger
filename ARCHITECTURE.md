# System Architecture — TokenLedger

## 1. High-Level Architecture

```
Browser (React 19 + Tailwind v4 + Recharts)
  ├── /                Landing Page & Live Sample Report Preview
  ├── /analyze         Plain-English AI Intake + Multi-Line Workload Builder (localStorage v1)
  └── /report/:id      Shareable Public Report View (non-PII)
        │
        ├── POST /api/intake ──────► Express Server (server.ts, Port 3000)
        │                              ├── SlidingWindowRateLimiter (10 req / 15m / IP)
        │                              ├── DailySpendTracker ($5.00/day hard cap)
        │                              └── @google/genai (gemini-4-hydrogen) + Zod Validation
        │
        ├── POST /api/leads ───────► Express Server
        │                              ├── SlidingWindowRateLimiter (15 req / 15m / IP)
        │                              └── Resend API (Transactional Confirmation Email)
        │
        ├── GET /api/og/:id.svg ───► Dynamic 1200x630 SVG Open Graph Card Generator
        ├── GET /report/:id ───────► SSR OG / Twitter Meta Injection via Firestore REST API
        │
        └── Firebase Firestore (Web Modular SDK + Hardened Security Rules)
              ├── /public_reports/{reportId}  (Non-PII, allow get, allow list: false, immutable)
              └── /leads/{leadId}             (PII-isolated, allow create, allow read: false)
```

## 2. Data Flow: Natural-Language Input to Shareable Report

1. **Intake & Persistence:** The user types a plain-English description (up to 2,500 chars) or configures workload lines directly. Drafts persist automatically in `localStorage` (`tokenledger_workloads_v1`).
2. **Structured Extraction (`POST /api/intake`):** The Express server checks per-IP rate limits and reserves an estimated max call cost against the $5.00 daily cap before calling `gemini-4-hydrogen` with a strict `responseSchema`. The response is validated with `Zod` (`AiIntakeResponseSchema`) and checked against `MODEL_CATALOG`.
3. **Human Review Gate:** Extracted workloads render as editable cards with explicit `(Estimated)` labels for inferred fields and `missingInformation` notes. The cost engine does **not** run until the user clicks **Confirm & Calculate**.
4. **Deterministic Cost Calculation:** `runCostOptimizationEngine()` computes baseline spend, evaluates 4 sequential non-overlapping optimization levers, and models Meterline's 20% committed-capacity option separately.
5. **Report Sharing & Lead Capture:** Clicking **Save & Copy Share URL** writes a non-PII `PublicReport` document to Firestore `/public_reports/{reportId}`. If the user optionally submits the post-results email form, PII is written exclusively to `/leads/{leadId}` (`allow read: if false`) and `POST /api/leads` dispatches a confirmation email with the public `/report/:id` link.

## 3. Technology Stack Selection & Justification

- **React 19 + TypeScript + Vite:** Fast interactive state management for multi-line workload editing and instant client-side recalculation after confirmation.
- **Express (`server.ts`):** Handles server-only Gemini SDK calls, IP rate limiting, persistent $5/day spend capping, Resend email delivery, dynamic SVG Open Graph image rendering, and SSR OG tag injection for `/report/:id`.
- **Firebase Firestore (Enterprise):** Provides real persistent storage for `/public_reports` and `/leads` with zero-trust declarative security rules (`firestore.rules`) enforced by `@firebase/eslint-plugin-security-rules`. (Selected over Cloud SQL after region eligibility check returned `FEATURE_NOT_SUPPORTED` in `asia-east1`.)
- **Recharts + Tailwind CSS v4:** Renders the sequential savings waterfall chart cleanly across desktop and mobile viewports with accessible light and dark themes.

## 4. Controlling LLM Cost, Latency & Abuse

- **Model Choice:** Uses `gemini-4-hydrogen` with `ThinkingLevel.LOW` for low-latency, low-cost JSON extraction.
- **Input Cap:** Enforces a 2,500-character limit both in the UI and via Zod on `/api/intake`.
- **Per-IP Rate Limiting:** Sliding window of 10 intake requests per 15 minutes and 15 lead requests per 15 minutes per client IP (`trust proxy` enabled).
- **Hard $5.00/Day Cap:** `DailySpendTracker` persists daily UTC cumulative spend to `.data/llm-spend.json`, reserves worst-case cost prior to each call, settles actual token counts from `usageMetadata`, and blocks further LLM calls with HTTP `429` once `$5.00` is reached—leaving manual workload entry unaffected.

## 5. Protecting Sensitive Information

- `GEMINI_API_KEY` and `RESEND_API_KEY` exist solely in server-side `process.env` and never enter client bundles.
- `/public_reports/{reportId}` uses strict `hasOnly(...)` allowlists in `firestore.rules` to make storing `email` or `companyName` in public reports mathematically impossible.
- `/leads/{leadId}` enforces `allow read, list, update, delete: if false;` so client SDKs can never read or scrape contact details.

## 6. Scaling to 10,000 Reports per Day

1. **Deterministic Cost Engine:** Runs client-side or in stateless edge workers at near-zero compute cost (~0.2ms per report).
2. **AI Intake Caching & Quotas:** Cache normalized workload extraction hashes in Redis/Memorystore to avoid duplicate Gemini calls on common prompt templates; move `DailySpendTracker` and `SlidingWindowRateLimiter` from local file/memory into Redis.
3. **Database & OG Images:** Firestore Enterprise handles 10k writes/day comfortably within standard quotas; add CDN edge caching (`Cache-Control: s-maxage=86400`) in front of `/api/og/:id.svg` and `/report/:id` since public reports are immutable.
