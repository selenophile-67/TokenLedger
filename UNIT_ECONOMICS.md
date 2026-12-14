# Unit Economics — TokenLedger Lead-Generation Funnel

## 1. Estimated Value of a Converted Meterline Customer
Meterline monetizes qualified teams via **committed-use LLM capacity contracts** and **routing gateway volume**.
- **Target Customer Baseline Spend:** Mid-market / Series A–B startups averaging **$8,000/month** in gross LLM API spend (`$96,000/year`).
- **Contract Structure Assumption:** After TokenLedger's software-level optimizations (downgrade, caching, batching, routing) reduce list spend by ~40%, the customer routes **$4,800/month** (`$57,600/year`) of committed capacity through Meterline at a **20% discount to list**, or Meterline captures a **25% blended gross margin** on committed wholesale capacity spread + gateway management fee.
- **Annual Gross Profit per Customer:** `$57,600 * 25% = $14,400/year` (`$1,200/month` gross profit).
- **Estimated Customer Lifetime (18-month avg retention / 1.5 years):** **~$21,600 Gross LTV** (assuming modest net dollar retention offsets logo churn).

## 2. Customer Acquisition Cost (CAC) by GTM Channel
Because TokenLedger runs organic developer distribution, direct cash CAC is low while engineering/content time represents the primary cost:
- **Show HN / Product Hunt / Technical Blog Posts:** ~$0 ad spend; ~20 engineering hours (`$2,000` loaded cost) yielding ~600 visits and ~120 reports = **`$16.67` per report**; at 2.5% report-to-customer conversion (3 customers), **CAC ≈ `$667`**.
- **Public `/report/:id` Viral Sharing Loop:** Marginal cost is near `$0` (`Firestore + SVG OG` hosting < `$0.01/report`). Assumes every 10 shared reports bring 3 new report runs, compressing blended CAC to **~$400–$550**.
- **Founder Teardowns & MLOps Community Engagement:** ~10 hours/week (`$1,000/wk`) generating ~15 high-intent audits/week -> ~1 customer every 2 weeks -> **CAC ≈ `$2,000`**.
- **Meterline Gateway Inbound Cross-Sell:** **$0 incremental CAC** on existing gateway signups.

## 3. Required Funnel Conversion Rates
For a standard organic cohort of **1,000 monthly `/analyze` sessions**:
- **Analyzer Start -> Confirmed Report:** `65%` = **650 reports/month**
- **Confirmed Report -> High-Savings Qualified (`>$1,000/mo`):** `25%` = **162 high-savings reports**
- **High-Savings Report -> Email / Consultation Booked:** `12%` = **~19 consultations booked/month**
- **Consultation Booked -> Paying Meterline Customer:** `25%` = **~4.8 new customers/month** (effective report-to-customer rate = **0.74%** overall, or **3.0%** of high-savings reports).

## 4. Path to $1,000,000 ARR Within 18 Months
- At **$57,600 average annual contract value (ACV)** per customer (`$4,800/mo` committed capacity), `$1,000,000 ARR` requires:
  `1,000,000 / 57,600 = 17.36` -> **18 active paying customers** (representing ~$259,200 annual gross profit at 25% margin, or **70 customers** if measuring `$1M` net Meterline gross margin at `$14,400` gross profit/yr).
- Assuming ACV-based ARR (`18` customers) with `85%` annual logo retention over 18 months:
  - Need **~21 total customer closes** across months 1–18 (~1.2 closes/month average, ramping from 0.5/mo in Q1 to 2/mo by Q4).
  - At a `0.74%` report-to-close rate, closing 21 customers requires:
    `21 / 0.0074 = ~2,840 completed reports` over 18 months (~160 reports/month, or ~250 reports/month at the end-state run rate).
  - Even under a stricter **$1M Net Revenue** goal (`70` customers at `$14.4k` net revenue), the funnel needs ~9,500 reports over 18 months (~530 reports/month)—achievable via programmatic provider price-change alerts and viral `/report/:id` sharing without paid acquisition.
