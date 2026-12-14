import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { runCostOptimizationEngine } from '../../lib/calculator/cost-engine';
import { SAMPLE_WORKLOADS } from '../../lib/storage/workloads';

interface LandingPageProps {
  onStartAnalyze: (loadSample?: boolean) => void;
}

const FAQ_ITEMS = [
  {
    q: 'Is my data stored?',
    a: 'Your workload drafts stay in your browser localStorage so nothing is lost on reload. No account is required to run an analysis. Your optimization breakdown is only stored in our database if you click Save & Share Report, and your email address is stored privately only if you choose to receive a copy or price alerts—public report URLs never expose emails or company names.',
  },
  {
    q: 'How accurate is this?',
    a: 'Every dollar figure is calculated by a deterministic TypeScript pricing engine using verified list rates, caching rules, and batch discounts published in official OpenAI, Anthropic, Google, Mistral, DeepSeek, and Groq documentation. Where an optimization depends on traffic behavior (such as routing split or cache hit rate), the exact assumption is disclosed and editable.',
  },
  {
    q: 'Does this tool change my existing API configuration?',
    a: 'No. TokenLedger is a read-only planning and cost-auditing platform. It never connects to your provider keys or alters your production endpoints. You receive concrete model recommendations and estimated savings to review with your engineering team.',
  },
  {
    q: 'Which LLM providers are supported?',
    a: 'We currently support six providers across flagship, mid-tier, and economical tiers: OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq (hosted open-weight Llama and Qwen models).',
  },
  {
    q: 'Is this tool free?',
    a: 'Yes. TokenLedger is completely free to use with no login wall. Meterline sponsors this platform and offers optional committed-capacity reservations and intelligent routing gateway consultations for teams with larger monthly token spend.',
  },
];

function fmtUsd(n: number): string {
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

export const LandingPage: React.FC<LandingPageProps> = ({ onStartAnalyze }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const sampleReport = useMemo(() => runCostOptimizationEngine(SAMPLE_WORKLOADS), []);

  return (
    <main className="bg-slate-50 dark:bg-slate-950">
      {/* HERO SECTION */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
              Free LLM API Cost Optimizer · No login required
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl text-balance dark:text-slate-50">
              Cut LLM API spend without sacrificing output quality.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              Discover how much you overspend on AI APIs and identify cheaper verified models, caching, batching, and routing without compromising quality.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartAnalyze(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <span>Analyze My LLM Costs</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                See How It Works
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>6 providers</span>
              <span aria-hidden="true">·</span>
              <span>Deterministic math</span>
              <span aria-hidden="true">·</span>
              <span>Shareable reports</span>
            </div>
          </div>

          {/* Example Cost Optimization Report Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Illustrative Example Report · 3 Production Workloads
                  </div>
                  <div className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    Support Bot, Ticket Triage & Code Review
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartAnalyze(true)}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
                >
                  Open in analyzer
                </button>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Current Spend
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-900 sm:text-xl dark:text-slate-50">
                    {fmtUsd(sampleReport.originalMonthlySpend)}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Optimized
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-900 sm:text-xl dark:text-slate-50">
                    {fmtUsd(sampleReport.optimizedMonthlySpend)}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </div>
                </div>
                <div className="rounded-lg border border-green-200 bg-green-50 p-3.5 dark:border-green-900/60 dark:bg-green-950/40">
                  <div className="text-xs font-medium text-green-800 dark:text-green-300">
                    Annual Savings
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-green-700 sm:text-xl dark:text-green-400">
                    {fmtUsd(sampleReport.annualSavings)}
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                {[
                  {
                    label: 'Model tier right-sizing',
                    val: sampleReport.leverTotals.modelDowngrade,
                  },
                  {
                    label: 'Prompt caching',
                    val: sampleReport.leverTotals.promptCaching,
                  },
                  {
                    label: '24h Batch processing',
                    val: sampleReport.leverTotals.batchProcessing,
                  },
                  {
                    label: 'Intelligent routing (70/30)',
                    val: sampleReport.leverTotals.intelligentRouting,
                  },
                ].map((lever) => {
                  const pct =
                    sampleReport.originalMonthlySpend > 0
                      ? Math.round((lever.val / sampleReport.originalMonthlySpend) * 100)
                      : 0;
                  return (
                    <div key={lever.label} className="text-xs">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                        <span>{lever.label}</span>
                        <span className="font-mono font-semibold text-green-700 dark:text-green-400">
                          -{fmtUsd(lever.val)}/mo ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-green-600"
                          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-3.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <span>
                  Meterline committed capacity (-20%):{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    -{fmtUsd(sampleReport.committedCapacityMonthlySavings)}/mo
                  </strong>{' '}
                  additional
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-green-700 dark:text-green-400">
                  <TrendingDown className="h-3.5 w-3.5" />
                  {sampleReport.savingsPercentage.toFixed(0)}% saved
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEM SECTION */}
      <section className="border-b border-slate-200 py-16 dark:border-slate-800">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance dark:text-slate-50">
              Where engineering teams silently overspend on LLM APIs
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Most API bills are inflated by five structural pricing gaps rather than token volume alone.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                num: '01',
                title: 'Frontier models on simple tasks',
                body: 'Running classification, extraction, or basic triage on flagship reasoning models instead of verified economical tiers.',
              },
              {
                num: '02',
                title: 'Uncached system prompts',
                body: 'Paying full input token rates repeatedly for identical 2k+ token instructions and tool definitions.',
              },
              {
                num: '03',
                title: 'Skipping 24h Batch APIs',
                body: 'Sending nightly evaluations, ticket tagging, and document summaries synchronously instead of using 50%-off batch endpoints.',
              },
              {
                num: '04',
                title: 'Zero request routing',
                body: 'Treating every live user message as hard instead of routing routine prompts to fast, low-cost models.',
              },
              {
                num: '05',
                title: 'Paying pure list rates',
                body: 'Scaling predictable monthly token volume on on-demand pricing without committed-capacity discounts.',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {item.num}
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section
        id="how-it-works"
        className="border-b border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              How It Works
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Go from plain-English description or exact token specs to an auditable savings breakdown in under two minutes.
            </p>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              {
                step: '01. Describe Your Workload',
                body: 'Paste a plain-English description of your AI features—or fill out the multi-line workload builder directly with provider, volume, and quality requirements.',
              },
              {
                step: '02. Analyze Your Spending',
                body: 'Review any inferred token estimates before confirming. Our deterministic engine calculates baseline spend and evaluates levers sequentially without double-counting.',
              },
              {
                step: '03. Discover Your Savings',
                body: 'Inspect your sequential waterfall chart, top three model alternatives per workload, actionable implementation steps, and a private or shareable report link.',
              },
            ].map((s) => (
              <div
                key={s.step}
                className="border-t border-slate-200 pt-5 dark:border-slate-800"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {s.step}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES BENTO */}
      <section id="features" className="border-b border-slate-200 py-16 dark:border-slate-800">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
                Built for engineering rigor and CFO transparency
              </h2>
              <p className="mt-2 max-w-2xl text-base text-slate-600 dark:text-slate-400">
                No vague multipliers or opaque AI guesses—every recommendation traces back to published provider documentation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartAnalyze(false)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
            >
              <span>Launch Cost Analyzer</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6 md:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                <Layers className="h-4 w-4" />
                <span>Multi-provider model comparison</span>
              </div>
              <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                Compare 18+ models across OpenAI, Anthropic, Gemini, Mistral, DeepSeek, and Groq
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Every provider includes verified Flagship, Mid-tier, and Economical options mapped to task-specific quality tiers (Chat, Classification, Summarization, Code, RAG, and Agentic).
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                AI-powered workload intake
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Describe your stack in plain English. Structured JSON validation extracts workloads while flagging any estimated fields for your review—with full manual fallback.
              </p>
            </div>

            {[
              {
                title: 'Deterministic cost calculations',
                body: 'All token math, tier filtering, and savings rollups execute in pure TypeScript code—never via LLM arithmetic.',
              },
              {
                title: 'Prompt caching & Batch API analysis',
                body: 'Applies exact provider rules, minimum token thresholds, write multipliers, and storage fees only where supported.',
              },
              {
                title: 'Intelligent routing & Shareable reports',
                body: 'Models editable 70/30 complexity routing on interactive volume, prevents double-counting, and generates clean /report/:id links.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {feat.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUST & PRICING SECTION */}
      <section
        id="pricing"
        className="border-b border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-green-700 dark:text-green-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Methodology & Trust Guarantees</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Transparent pricing rules. Zero account friction.
            </h2>
            <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              {[
                'Calculations are 100% deterministic and audited by automated unit tests.',
                'All input, output, caching, and batch rates come directly from official provider pricing docs.',
                'Model downgrade options are gated by documented task quality tiers—never downgraded blindly.',
                'You review and confirm every AI-extracted value before any cost report is generated.',
                'No login or email address is required to inspect your complete cost optimization results.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pricing · For Developers, Founders & Engineering Teams
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
                  $0
                </span>
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Free forever for workload audits
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Unlimited multi-line workload audits, sequential waterfall charts, and shareable public report links. Teams spending over $1,000/month can optionally request a Meterline committed-capacity consultation.
              </p>
              <button
                type="button"
                onClick={() => onStartAnalyze(false)}
                className="mt-6 w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Analyze My LLM Costs
              </button>
              <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Illustrative benchmark note: Sample 3-workload stack above demonstrates typical savings across GPT-4o, Claude Sonnet/Opus, and batch triage; actual savings depend on your token ratios.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ SECTION */}
      <section id="faq" className="py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-base font-semibold text-slate-900 hover:bg-slate-50 dark:text-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
};
