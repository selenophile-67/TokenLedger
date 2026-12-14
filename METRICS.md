# Product Analytics & North Star Metrics — TokenLedger

TokenLedger is a low-frequency, high-intent B2B lead-generation product—engineering leaders audit their LLM spend quarterly or before architectural migrations rather than daily. Consequently, **Daily Active Users (DAU) is the wrong metric** and would incentivize noisy vanity reminders.

## North Star Metric
**Qualified High-Savings Leads Generated per Week (`>$1,000/mo` identified savings with verified email or consultation request).**

**Justification:** This metric aligns user value with Meterline's business model. A lead only qualifies when (1) the user trusts the deterministic math enough to confirm real production volumes, (2) our engine discovers substantial genuine waste (`>$1,000/mo`), and (3) the user voluntarily provides contact information to save the report or discuss committed capacity.

## Three Input Metrics That Drive the North Star
1. **Workload-to-Report Confirmation Rate (`report_generated / workload_started`):** Measures friction in both AI intake and manual multi-line input. Target: `>= 65%`.
2. **Report-to-Email Conversion Rate (`email_signup_completed / report_generated`):** Measures whether the results dashboard, waterfall chart, and model alternatives deliver enough clarity to earn trust after results are displayed. Target: `>= 15%`.
3. **Organic Share Multiplier (`share_url_opened / report_saved`):** Measures how often engineers forward `/report/:id` links to CTOs, finance leads, or peers, creating zero-CAC top-of-funnel growth. Target: `>= 1.5x`.

## What to Instrument First
Instrument the core funnel events already wired in `src/lib/storage/workloads.ts` -> `/api/events`:
1. `workload_started` and `ai_intake_attempted` vs `manual_fallback_used` (tracks whether AI intake speeds onboarding or creates drop-off).
2. `report_generated` with `monthlySavings` bucket (tracks high-savings vs low-savings distribution).
3. `report_saved`, `email_signup_completed`, and `consultation_cta_clicked` (measures lead conversion directly).

## Pivot / Direction-Change Metric
If **Report-to-Consultation Conversion among High-Savings Reports (`>$1,000/mo`) stays below `2%` over 200+ qualified audits**, it signals that teams want automated execution rather than another static spreadsheet. That threshold would trigger pivoting TokenLedger from a standalone audit calculator into a **one-click Meterline Routing Gateway drop-in proxy** that proves savings on live shadow traffic automatically.
