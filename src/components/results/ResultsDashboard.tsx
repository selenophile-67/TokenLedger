import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Loader2,
  Mail,
  Share2,
  TrendingDown,
} from 'lucide-react';
import { TIER_LABELS } from '../../lib/models/catalog';
import {
  generateSecureId,
  saveLeadSubmission,
  savePublicReport,
} from '../../lib/firebase/client';
import { SavingsWaterfallChart } from '../charts/SavingsWaterfallChart';
import type { CostOptimizationReport, WorkloadInput } from '../../types/optimizer';

interface ResultsDashboardProps {
  report: CostOptimizationReport;
  workloads: WorkloadInput[];
  publicReportId: string | null;
  isPublicReadOnly?: boolean;
  onReportSaved: (reportId: string) => void;
  onBackToEdit?: () => void;
  onAnalyzeOwnStack?: () => void;
  onTrackEvent: (
    event:
      | 'report_saved'
      | 'share_url_opened'
      | 'email_signup_completed'
      | 'high_savings_lead_identified'
      | 'consultation_cta_clicked'
      | 'price_alert_subscribed',
    meta?: Record<string, string | number | boolean>
  ) => void;
}

function fmtUsd(val: number, decimals = 0): string {
  return val.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({
  report,
  workloads,
  publicReportId,
  isPublicReadOnly = false,
  onReportSaved,
  onBackToEdit,
  onAnalyzeOwnStack,
  onTrackEvent,
}) => {
  const [savingPublic, setSavingPublic] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Lead Capture / Save by Email state
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [spendingBand, setSpendingBand] = useState('');
  const [priceAlertsOptIn, setPriceAlertsOptIn] = useState(report.lowSavingsScenario);
  const [consultationRequested, setConsultationRequested] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<{
    reportUrl: string;
    emailMessage: string;
  } | null>(null);

  const reportTitle =
    workloads.length === 1
      ? `${workloads[0].name} Cost Audit`
      : `${workloads.length}-Workload LLM Cost Audit`;

  const ensureSavedReportId = async (): Promise<string> => {
    if (publicReportId) return publicReportId;
    const newId = generateSecureId('rep');
    await savePublicReport(newId, reportTitle, workloads, report);
    onReportSaved(newId);
    onTrackEvent('report_saved', {
      workloads: workloads.length,
      monthlySavings: Math.round(report.monthlySavings),
    });
    return newId;
  };

  const handleShareOrSaveLink = async () => {
    setSaveError(null);
    setSavingPublic(true);
    try {
      const id = await ensureSavedReportId();
      const shareUrl = `${window.location.origin}/report/${id}`;
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 3000);
    } catch {
      setSaveError('Unable to save shareable report right now. Please try again.');
    } finally {
      setSavingPublic(false);
    }
  };

  const handleConsultationCta = () => {
    onTrackEvent('consultation_cta_clicked', {
      monthlySavings: Math.round(report.monthlySavings),
    });
    setConsultationRequested(true);
    document.getElementById('lead-capture-panel')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLeadError('Please enter a valid email address.');
      return;
    }
    if (!consentAccepted) {
      setLeadError('Please confirm consent to store your report and contact details.');
      return;
    }

    setLeadSubmitting(true);
    try {
      const savedReportId = await ensureSavedReportId();
      const leadId = generateSecureId('lead');

      // Store private lead info in write-only Firestore /leads collection
      await saveLeadSubmission(leadId, {
        reportId: savedReportId,
        email: trimmedEmail,
        companyName: companyName.trim() || undefined,
        jobRole: jobRole.trim() || undefined,
        spendingBand: spendingBand || undefined,
        priceAlertsOptIn,
        consultationRequested,
        consentAccepted: true,
      });

      // Trigger server-side rate-limited transactional confirmation email
      const topRec =
        report.recommendations[0]?.title ||
        'Keep monitoring model price drops across your stack';

      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: savedReportId,
          email: trimmedEmail,
          companyName: companyName.trim() || undefined,
          jobRole: jobRole.trim() || undefined,
          spendingBand: spendingBand || undefined,
          priceAlertsOptIn,
          consultationRequested,
          consentAccepted: true,
          reportTitle,
          originalMonthlySpend: report.originalMonthlySpend,
          optimizedMonthlySpend: report.optimizedMonthlySpend,
          monthlySavings: report.monthlySavings,
          annualSavings: report.annualSavings,
          savingsPercentage: report.savingsPercentage,
          topRecommendation: topRec,
        }),
      });

      const apiData = (await res.json()) as {
        ok?: boolean;
        reportUrl?: string;
        emailMessage?: string;
        error?: string;
      };

      const fallbackUrl = `${window.location.origin}/report/${savedReportId}`;
      onTrackEvent('email_signup_completed', {
        consultationRequested,
        priceAlertsOptIn,
      });
      if (priceAlertsOptIn) {
        onTrackEvent('price_alert_subscribed');
      }
      if (report.highSavingsScenario) {
        onTrackEvent('high_savings_lead_identified', {
          monthlySavings: Math.round(report.monthlySavings),
        });
      }

      setLeadSuccess({
        reportUrl: apiData.reportUrl || fallbackUrl,
        emailMessage:
          apiData.emailMessage ||
          'Report saved and linked to your private email record.',
      });
    } catch {
      setLeadError('Unable to save your lead details right now. Please try again.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  const currentUrl = publicReportId
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/report/${publicReportId}`
    : null;

  const shareText = `Our TokenLedger LLM API audit identified ${fmtUsd(report.annualSavings)}/yr (${report.savingsPercentage.toFixed(0)}%) in potential savings.`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Top Action Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-center dark:border-slate-800 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{isPublicReadOnly ? 'Shared Public Report' : 'Optimization Report'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Catalog {report.catalogVersion}</span>
            {publicReportId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">ID {publicReportId}</span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
            {reportTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isPublicReadOnly && onBackToEdit && (
            <button
              type="button"
              onClick={onBackToEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Edit Workloads</span>
            </button>
          )}

          {isPublicReadOnly && onAnalyzeOwnStack && (
            <button
              type="button"
              onClick={onAnalyzeOwnStack}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600"
            >
              <span>Analyze Your Own LLM Stack</span>
            </button>
          )}

          <button
            type="button"
            disabled={savingPublic}
            onClick={handleShareOrSaveLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {savingPublic ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : copiedUrl ? (
              <Check className="h-4 w-4 text-green-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span>
              {copiedUrl
                ? 'Report Link Copied'
                : publicReportId
                  ? 'Copy Report URL'
                  : 'Save & Copy Share URL'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {saveError}
        </div>
      )}

      {currentUrl && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900 no-print">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
            <Share2 className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
            <span className="font-medium">Public URL (no email or company exposed):</span>
            <code className="font-mono text-slate-900 dark:text-slate-100 truncate">
              {currentUrl}
            </code>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(currentUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400"
            >
              <span>Share on X</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400"
            >
              <span>Share on LinkedIn</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* A. MAIN FINANCIAL SUMMARY */}
      <section aria-label="Financial summary" className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Current Monthly Spend
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 sm:text-4xl dark:text-slate-50">
            {fmtUsd(report.originalMonthlySpend)}
          </div>
          <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Projected annual baseline:{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
              {fmtUsd(report.originalAnnualSpend)}/yr
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Optimized Monthly Spend
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-900 sm:text-4xl dark:text-slate-50">
            {fmtUsd(report.optimizedMonthlySpend)}
          </div>
          <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Projected annual after optimization:{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
              {fmtUsd(report.optimizedAnnualSpend)}/yr
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-green-300 bg-green-50 p-6 dark:border-green-900/70 dark:bg-green-950/40">
          <div className="flex items-center justify-between text-xs font-semibold text-green-800 dark:text-green-300">
            <span>Potential Annual Savings</span>
            <span className="inline-flex items-center gap-1 font-mono">
              <TrendingDown className="h-3.5 w-3.5" />
              {report.savingsPercentage.toFixed(1)}% saved
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-green-700 sm:text-4xl dark:text-green-400">
            {fmtUsd(report.annualSavings)}
          </div>
          <div className="mt-2 text-xs text-green-900 dark:text-green-300">
            Monthly reduction:{' '}
            <span className="font-mono font-semibold">
              {fmtUsd(report.monthlySavings)}/mo
            </span>
            {report.committedCapacityMonthlySavings > 0 && (
              <>
                {' '}
                · +{fmtUsd(report.committedCapacityMonthlySavings)}/mo with Meterline (-20%)
              </>
            )}
          </div>
        </div>
      </section>

      {/* F. HIGH-SAVINGS SCENARIO (> $1,000/mo) */}
      {report.highSavingsScenario && (
        <section className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-6 dark:border-blue-900 dark:bg-blue-950/40">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
                <Building2 className="h-4 w-4" />
                <span>High-Volume Savings Opportunity · Meterline Committed Capacity</span>
              </div>
              <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                Capture an additional {fmtUsd(report.committedCapacityAnnualSavings)}/yr with committed API capacity
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                Because your workloads can save over $1,000/month, Meterline’s committed-use API capacity and routing gateway can unlock an illustrative additional 20% discount ({fmtUsd(report.committedCapacityMonthlySavings)}/mo) below standard list pricing—bringing monthly spend down to{' '}
                <strong className="font-mono">
                  {fmtUsd(report.spendWithCommittedCapacity)}/mo
                </strong>
                .
              </p>
            </div>
            {!isPublicReadOnly && (
              <button
                type="button"
                onClick={handleConsultationCta}
                className="inline-flex items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Request Capacity Consultation
              </button>
            )}
          </div>
        </section>
      )}

      {/* G. LOW-SAVINGS SCENARIO (< $50/mo) */}
      {report.lowSavingsScenario && (
        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Bell className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <span>Already Efficient · Honest Assessment</span>
              </div>
              <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                Your current LLM stack is already cost-efficient
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Identified immediate core savings are under $50/month ({fmtUsd(report.monthlySavings, 2)}/mo). Rather than overstating minor tweaks, we recommend subscribing to price-drop alerts when providers release cheaper models or cut rates for your stack.
              </p>
            </div>
            {!isPublicReadOnly && (
              <button
                type="button"
                onClick={() => {
                  setPriceAlertsOptIn(true);
                  document.getElementById('lead-capture-panel')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                Get Price-Drop Alerts
              </button>
            )}
          </div>
        </section>
      )}

      {/* D. SAVINGS CONTRIBUTION WATERFALL CHART */}
      <section className="mt-6">
        <SavingsWaterfallChart report={report} />
      </section>

      {/* B & C. PER-WORKLOAD BREAKDOWN & TOP 3 ALTERNATIVES */}
      <section aria-labelledby="breakdown-heading" className="mt-8 space-y-5">
        <div>
          <h2
            id="breakdown-heading"
            className="font-display text-xl font-bold text-slate-900 dark:text-slate-50"
          >
            Per-Workload Breakdown & Top Model Alternatives
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Every alternative below satisfies your documented quality tier for that workload’s task type.
          </p>
        </div>

        {report.workloadResults.map((wr) => (
          <article
            key={wr.workloadId}
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  {wr.workloadName}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    Current: <strong className="text-slate-900 dark:text-slate-200">{wr.currentModel.providerName} {wr.currentModel.name}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Recommended: <strong className="text-slate-900 dark:text-slate-200">{wr.selectedModel.providerName} {wr.selectedModel.name}</strong>
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {wr.oneSentenceExplanation}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-3 font-mono text-sm lg:border-t-0 lg:pt-0 lg:text-right dark:border-slate-800 shrink-0">
                <div>
                  <div className="text-xs font-sans text-slate-500 dark:text-slate-400">Current</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {fmtUsd(wr.baselineMonthlyCost, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-sans text-slate-500 dark:text-slate-400">Optimized</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {fmtUsd(wr.afterRoutingCost, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-sans text-green-700 dark:text-green-400">Savings</div>
                  <div className="mt-0.5 font-bold text-green-700 dark:text-green-400">
                    {fmtUsd(wr.totalCoreMonthlySavings, 2)} ({wr.savingsPct.toFixed(0)}%)
                  </div>
                </div>
              </div>
            </div>

            {/* Top 3 Model Alternatives */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Top {wr.topAlternatives.length} Suitable Model Option{wr.topAlternatives.length === 1 ? '' : 's'}
              </h4>
              {wr.topAlternatives.length < 3 && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Fewer than three models shown because only {wr.topAlternatives.length} catalog model(s) satisfy your strict quality tier for this task.
                </p>
              )}

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Model & Provider</th>
                      <th className="py-2 px-3 font-medium">Quality Tier</th>
                      <th className="py-2 px-3 font-medium text-right">Est. Monthly Cost</th>
                      <th className="py-2 px-3 font-medium text-right">Relative Price</th>
                      <th className="py-2 pl-3 font-medium">Trade-off & Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {wr.topAlternatives.map((opt) => (
                      <tr key={opt.model.id} className="align-top">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {opt.model.name}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {opt.model.providerName}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {TIER_LABELS[opt.qualityTierForTask]}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {fmtUsd(opt.estimatedMonthlyCost, 2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                          {opt.relativePriceRatio.toFixed(2)}x
                        </td>
                        <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-400">
                          <span className="text-slate-800 dark:text-slate-200">{opt.keyTradeoff}</span>{' '}
                          {opt.recommendationReason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {wr.ineligibleReasons.length > 0 && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Excluded optimizations & guardrails:
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {wr.ineligibleReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        ))}
      </section>

      {/* E. ACTIONABLE RECOMMENDATIONS */}
      {report.recommendations.length > 0 && (
        <section aria-labelledby="recs-heading" className="mt-8">
          <h2
            id="recs-heading"
            className="font-display text-xl font-bold text-slate-900 dark:text-slate-50"
          >
            Actionable Recommendations
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {report.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    {rec.title}
                  </h3>
                  <span className="font-mono text-sm font-bold text-green-700 whitespace-nowrap dark:text-green-400">
                    -{fmtUsd(rec.expectedMonthlyImpact)}/mo
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{rec.reason}</p>
                <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <div>
                    <strong className="text-slate-700 dark:text-slate-300">Applies to:</strong>{' '}
                    {rec.workloadNames.join(', ')}
                  </div>
                  <div>
                    <strong className="text-slate-700 dark:text-slate-300">Assumptions:</strong>{' '}
                    {rec.assumptions}
                  </div>
                  <div>
                    <strong className="text-slate-700 dark:text-slate-300">Implementation:</strong>{' '}
                    {rec.supportingInfo}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* EMAIL LEAD CAPTURE (SHOWN ONLY AFTER RESULTS ARE DISPLAYED) */}
      {!isPublicReadOnly && (
        <section
          id="lead-capture-panel"
          aria-labelledby="save-email-heading"
          className="mt-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 no-print"
        >
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                <Mail className="h-4 w-4" />
                <span>Save Report & Optional Alerts</span>
              </div>
              <h2
                id="save-email-heading"
                className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
              >
                {report.lowSavingsScenario
                  ? 'Get notified when prices drop for your LLM stack'
                  : 'Email yourself this report & permanent share link'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Receive a clean summary in your inbox along with your public report link. Your email and company details are stored privately and never appear on the shared report URL.
              </p>
            </div>

            <div className="lg:col-span-7">
              {leadSuccess ? (
                <div className="rounded-lg border border-green-200 bg-green-50 p-5 dark:border-green-900/60 dark:bg-green-950/40">
                  <div className="flex items-center gap-2 font-display text-base font-semibold text-green-800 dark:text-green-300">
                    <Check className="h-5 w-5" />
                    <span>Report saved successfully</span>
                  </div>
                  <p className="mt-1.5 text-sm text-green-900 dark:text-green-200">
                    {leadSuccess.emailMessage}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Shareable URL:</span>
                    <code className="rounded bg-white px-2 py-1 font-mono text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                      {leadSuccess.reportUrl}
                    </code>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="lead-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Work or Personal Email *
                      </label>
                      <input
                        id="lead-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-company"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Company Name (Optional)
                      </label>
                      <input
                        id="lead-company"
                        type="text"
                        maxLength={120}
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Acme AI"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-role"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Job Role (Optional)
                      </label>
                      <input
                        id="lead-role"
                        type="text"
                        maxLength={100}
                        value={jobRole}
                        onChange={(e) => setJobRole(e.target.value)}
                        placeholder="CTO / Staff Engineer / Founder"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-band"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Monthly LLM Spend Band (Optional)
                      </label>
                      <select
                        id="lead-band"
                        value={spendingBand}
                        onChange={(e) => setSpendingBand(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value="">Prefer not to say</option>
                        <option value="Under $500/mo">Under $500/mo</option>
                        <option value="$500 - $2,500/mo">$500 – $2,500/mo</option>
                        <option value="$2,500 - $10,000/mo">$2,500 – $10,000/mo</option>
                        <option value="$10,000+/mo">$10,000+/mo</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={priceAlertsOptIn}
                        onChange={(e) => setPriceAlertsOptIn(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700"
                      />
                      <span>
                        Notify me when providers drop prices or release cheaper equivalents for my stack.
                      </span>
                    </label>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={consultationRequested}
                        onChange={(e) => setConsultationRequested(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700"
                      />
                      <span>
                        Request a consultation with Meterline on committed-use API capacity (-20% model) and routing gateway.
                      </span>
                    </label>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        required
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700"
                      />
                      <span>
                        I consent to storing this report and sending my confirmation email. My email will never be exposed on public report links. *
                      </span>
                    </label>
                  </div>

                  {leadError && (
                    <div role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                      {leadError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={leadSubmitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {leadSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving report…</span>
                      </>
                    ) : (
                      <span>Email & Save Report</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ASSUMPTIONS & PRICING REFERENCES */}
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <Info className="h-4 w-4 text-slate-500" />
          <span>Calculation Assumptions & Official Pricing References</span>
        </div>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {report.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {report.pricingReferences.map((ref) => (
            <a
              key={ref.provider}
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-slate-900 hover:underline dark:hover:text-slate-200"
            >
              <span>
                {ref.providerName} (verified {ref.lastVerified})
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
