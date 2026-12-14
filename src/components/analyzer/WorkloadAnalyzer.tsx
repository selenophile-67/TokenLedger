import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Copy,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MODEL_CATALOG,
  PROVIDERS,
  QUALITY_REQUIREMENT_INFO,
  TASK_TYPE_LABELS,
  getModelById,
  getModelsByProvider,
} from '../../lib/models/catalog';
import { validateWorkloads } from '../../lib/calculator/cost-engine';
import { MAX_INTAKE_LENGTH } from '../../lib/ai/schema';
import {
  SAMPLE_LOW_SAVINGS_WORKLOADS,
  SAMPLE_WORKLOADS,
  createEmptyWorkload,
} from '../../lib/storage/workloads';
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadInput,
} from '../../types/optimizer';

interface WorkloadAnalyzerProps {
  workloads: WorkloadInput[];
  routingSimplePct: number;
  naturalLanguageDraft: string;
  onChangeWorkloads: (next: WorkloadInput[]) => void;
  onChangeRoutingSplit: (pct: number) => void;
  onChangeDraft: (text: string) => void;
  onConfirmAndCalculate: () => void;
  onTrackEvent: (
    event:
      | 'workload_started'
      | 'workload_added'
      | 'ai_intake_attempted'
      | 'ai_intake_success'
      | 'manual_fallback_used',
    meta?: Record<string, string | number | boolean>
  ) => void;
}

const EXAMPLE_NL_PROMPT =
  'We run a customer support chatbot using GPT-4o handling around 120,000 conversations per month with a long shared system prompt and moderate responses. We also run a nightly batch job on Claude Sonnet 5.5 that classifies 450,000 support tickets into categories.';

const PROVIDER_LIST = Object.values(PROVIDERS);
const TASK_LIST = Object.entries(TASK_TYPE_LABELS) as Array<[TaskType, string]>;
const QUALITY_LIST = Object.entries(QUALITY_REQUIREMENT_INFO) as Array<
  [QualityRequirement, { label: string; description: string }]
>;

export const WorkloadAnalyzer: React.FC<WorkloadAnalyzerProps> = ({
  workloads,
  routingSimplePct,
  naturalLanguageDraft,
  onChangeWorkloads,
  onChangeRoutingSplit,
  onChangeDraft,
  onConfirmAndCalculate,
  onTrackEvent,
}) => {
  const [extracting, setExtracting] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [intakeBanner, setIntakeBanner] = useState<{
    confidence: string;
    notes: string;
  } | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const validationErrors = useMemo(() => validateWorkloads(workloads), [workloads]);

  const totals = useMemo(() => {
    return workloads.reduce(
      (acc, w) => {
        const reqs = Number.isFinite(w.requestsPerMonth) ? Math.max(0, w.requestsPerMonth) : 0;
        const inp = Number.isFinite(w.avgInputTokens) ? Math.max(0, w.avgInputTokens) : 0;
        const out = Number.isFinite(w.avgOutputTokens) ? Math.max(0, w.avgOutputTokens) : 0;
        return {
          requests: acc.requests + reqs,
          inputTokens: acc.inputTokens + reqs * inp,
          outputTokens: acc.outputTokens + reqs * out,
        };
      },
      { requests: 0, inputTokens: 0, outputTokens: 0 }
    );
  }, [workloads]);

  const handleExtractFromEnglish = async () => {
    setIntakeError(null);
    setIntakeBanner(null);

    const trimmed = naturalLanguageDraft.trim();
    if (trimmed.length < 10) {
      setIntakeError('Describe your LLM workload in at least 10 characters before extracting.');
      return;
    }

    onTrackEvent('ai_intake_attempted', { length: trimmed.length });
    setExtracting(true);

    try {
      const res = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        workloads?: WorkloadInput[];
        overallConfidence?: string;
        globalNotes?: string;
      };

      if (!res.ok || !data.ok || !data.workloads) {
        onTrackEvent('manual_fallback_used', { reason: data.error || 'intake_failed' });
        setIntakeError(
          data.error ||
            'Could not extract structured workloads. Your description is preserved; use the manual builder below.'
        );
        return;
      }

      onTrackEvent('ai_intake_success', { count: data.workloads.length });
      onChangeWorkloads(data.workloads);
      setIntakeBanner({
        confidence: data.overallConfidence || 'medium',
        notes:
          data.globalNotes ||
          'Review every extracted field below—especially items marked as estimated—before calculating.',
      });
      setShowErrors(false);
    } catch {
      onTrackEvent('manual_fallback_used', { reason: 'network_error' });
      setIntakeError(
        'Network error reaching AI intake. Your text is preserved; add or edit workloads manually below.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const updateWorkload = (id: string, patch: Partial<WorkloadInput>) => {
    onChangeWorkloads(
      workloads.map((w) => (w.id === id ? { ...w, ...patch } : w))
    );
  };

  const handleProviderChange = (id: string, provider: ProviderId) => {
    const models = getModelsByProvider(provider);
    const defaultModel = models[0] ?? MODEL_CATALOG[0];
    updateWorkload(id, {
      provider,
      modelId: defaultModel.id,
    });
  };

  const handleAddWorkload = () => {
    if (workloads.length === 0) {
      onTrackEvent('workload_started');
    } else {
      onTrackEvent('workload_added', { total: workloads.length + 1 });
    }
    onChangeWorkloads([...workloads, createEmptyWorkload(workloads.length + 1)]);
  };

  const handleDuplicate = (wl: WorkloadInput) => {
    onTrackEvent('workload_added', { total: workloads.length + 1 });
    onChangeWorkloads([
      ...workloads,
      {
        ...wl,
        id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${wl.name} (Copy)`,
      },
    ]);
  };

  const handleDelete = (id: string) => {
    onChangeWorkloads(workloads.filter((w) => w.id !== id));
  };

  const handleClearAll = () => {
    onChangeWorkloads([]);
    setIntakeBanner(null);
    setShowErrors(false);
  };

  const handleReset = () => {
    onChangeWorkloads([createEmptyWorkload(1)]);
    onChangeRoutingSplit(70);
    onChangeDraft('');
    setIntakeError(null);
    setIntakeBanner(null);
    setShowErrors(false);
  };

  const handleConfirm = () => {
    setShowErrors(true);
    if (validationErrors.length > 0) {
      return;
    }
    onConfirmAndCalculate();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Page Header & Workspace Utilities */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
            Analyze Your LLM API Workloads
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Describe your workloads in plain English or configure each line manually, review any estimates, and confirm to run the deterministic engine.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChangeWorkloads(SAMPLE_WORKLOADS);
              setIntakeBanner(null);
              setShowErrors(false);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Load Sample Stack
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeWorkloads(SAMPLE_LOW_SAVINGS_WORKLOADS);
              setIntakeBanner(null);
              setShowErrors(false);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Load Lean Stack
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Clear All
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Form</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: PLAIN-ENGLISH AI WORKLOAD INTAKE */}
      <section
        aria-labelledby="ai-intake-heading"
        className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2
              id="ai-intake-heading"
              className="flex items-center gap-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <span>Describe your workloads in plain English</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Skip token math if you don’t know exact counts—AI converts your description into editable workload cards and flags inferred estimates for review.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeDraft(EXAMPLE_NL_PROMPT)}
            className="self-start text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
          >
            Use example description
          </button>
        </div>

        <div className="mt-4">
          <label htmlFor="nl-intake-textarea" className="sr-only">
            Natural-language LLM workload description
          </label>
          <textarea
            id="nl-intake-textarea"
            rows={4}
            maxLength={MAX_INTAKE_LENGTH}
            value={naturalLanguageDraft}
            onChange={(e) => onChangeDraft(e.target.value)}
            placeholder="Example: We run a customer support chatbot using GPT-4o (~40,000 conversations/month with a long system prompt) and a nightly ticket classifier on Claude Sonnet handling 200,000 tickets."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
          />
          <div className="mt-2 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {naturalLanguageDraft.length} / {MAX_INTAKE_LENGTH} characters
            </span>
            <button
              type="button"
              disabled={extracting}
              onClick={handleExtractFromEnglish}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              {extracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Extracting workloads…</span>
                </>
              ) : (
                <span>Extract Workloads for Review</span>
              )}
            </button>
          </div>
        </div>

        {extracting && (
          <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="h-4 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        )}

        {intakeError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <div>
              <span className="font-semibold">Manual fallback active:</span> {intakeError}
            </div>
          </div>
        )}

        {intakeBanner && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-sm text-slate-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-slate-200"
          >
            <div className="font-semibold text-blue-900 dark:text-blue-300">
              Workloads extracted ({intakeBanner.confidence} confidence) — Review & confirm below
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {intakeBanner.notes}
            </p>
          </div>
        )}
      </section>

      {/* SECTION 2: MULTI-LINE WORKLOAD BUILDER */}
      <section aria-labelledby="workloads-heading" className="mt-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2
              id="workloads-heading"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              Workload Lines ({workloads.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Each line represents an independent AI feature, job, or pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddWorkload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>Add Workload</span>
          </button>
        </div>

        {workloads.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              No workloads configured yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              Describe your AI stack above, add a manual workload line, or load our realistic 3-workload sample stack to explore the optimizer.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleAddWorkload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                <Plus className="h-4 w-4" />
                <span>Add First Workload</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeWorkloads(SAMPLE_WORKLOADS)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Load Sample Stack
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {workloads.map((wl, index) => {
              const providerModels = getModelsByProvider(wl.provider);
              const activeModel = getModelById(wl.modelId);
              const inferred = new Set(wl.inferredFields ?? []);

              const isReqInvalid =
                !Number.isInteger(wl.requestsPerMonth) || wl.requestsPerMonth <= 0;
              const isInInvalid =
                !Number.isFinite(wl.avgInputTokens) || wl.avgInputTokens < 0;
              const isOutInvalid =
                !Number.isFinite(wl.avgOutputTokens) || wl.avgOutputTokens < 0;
              const isPrefixInvalid =
                !Number.isFinite(wl.repeatedPrefixPct) ||
                wl.repeatedPrefixPct < 0 ||
                wl.repeatedPrefixPct > 100;
              const isBatchInvalid =
                !Number.isFinite(wl.batchEligiblePct) ||
                wl.batchEligiblePct < 0 ||
                wl.batchEligiblePct > 100;

              return (
                <article
                  key={wl.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center dark:border-slate-800">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold">
                          #{String(index + 1).padStart(2, '0')}
                        </span>
                        {activeModel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">
                              ${activeModel.inputPricePer1M.toFixed(2)} in / $
                              {activeModel.outputPricePer1M.toFixed(2)} out per 1M
                            </span>
                          </>
                        )}
                        {inferred.size > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Contains AI-estimated fields — please verify
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-2">
                        <label htmlFor={`wl-name-${wl.id}`} className="sr-only">
                          Workload name
                        </label>
                        <input
                          id={`wl-name-${wl.id}`}
                          type="text"
                          value={wl.name}
                          maxLength={100}
                          onChange={(e) => updateWorkload(wl.id, { name: e.target.value })}
                          placeholder="e.g. Customer Support Chatbot"
                          className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-display text-base font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(wl)}
                        title="Duplicate workload"
                        aria-label={`Duplicate ${wl.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(wl.id)}
                        title="Delete workload"
                        aria-label={`Delete ${wl.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {wl.notes && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                      <span>{wl.notes}</span>
                    </div>
                  )}

                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {/* Provider */}
                    <div>
                      <label
                        htmlFor={`wl-provider-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Current Provider
                        {inferred.has('provider') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <select
                        id={`wl-provider-${wl.id}`}
                        value={wl.provider}
                        onChange={(e) =>
                          handleProviderChange(wl.id, e.target.value as ProviderId)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {PROVIDER_LIST.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Model */}
                    <div>
                      <label
                        htmlFor={`wl-model-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Current Model
                        {inferred.has('modelId') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <select
                        id={`wl-model-${wl.id}`}
                        value={wl.modelId}
                        onChange={(e) => updateWorkload(wl.id, { modelId: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {providerModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (${m.inputPricePer1M}/${m.outputPricePer1M})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Task Type */}
                    <div>
                      <label
                        htmlFor={`wl-task-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Task Type
                        {inferred.has('taskType') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <select
                        id={`wl-task-${wl.id}`}
                        value={wl.taskType}
                        onChange={(e) =>
                          updateWorkload(wl.id, { taskType: e.target.value as TaskType })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {TASK_LIST.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quality Requirement */}
                    <div>
                      <label
                        htmlFor={`wl-quality-${wl.id}`}
                        className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <span>Quality Requirement</span>
                        <span
                          title={QUALITY_REQUIREMENT_INFO[wl.qualityRequirement].description}
                          className="inline-flex text-slate-400 hover:text-slate-600"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </span>
                      </label>
                      <select
                        id={`wl-quality-${wl.id}`}
                        value={wl.qualityRequirement}
                        onChange={(e) =>
                          updateWorkload(wl.id, {
                            qualityRequirement: e.target.value as QualityRequirement,
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {QUALITY_LIST.map(([val, info]) => (
                          <option key={val} value={val}>
                            {info.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {QUALITY_REQUIREMENT_INFO[wl.qualityRequirement].description}
                      </p>
                    </div>

                    {/* Monthly Requests */}
                    <div>
                      <label
                        htmlFor={`wl-reqs-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Requests / Month
                        {inferred.has('requestsPerMonth') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <input
                        id={`wl-reqs-${wl.id}`}
                        type="number"
                        min={1}
                        step={1}
                        value={wl.requestsPerMonth}
                        onChange={(e) =>
                          updateWorkload(wl.id, {
                            requestsPerMonth: Number(e.target.value),
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      {showErrors && isReqInvalid && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Must be a positive integer.
                        </p>
                      )}
                    </div>

                    {/* Avg Input Tokens */}
                    <div>
                      <label
                        htmlFor={`wl-in-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Avg Input Tokens / Req
                        {inferred.has('avgInputTokens') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <input
                        id={`wl-in-${wl.id}`}
                        type="number"
                        min={0}
                        step={1}
                        value={wl.avgInputTokens}
                        onChange={(e) =>
                          updateWorkload(wl.id, {
                            avgInputTokens: Number(e.target.value),
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      {showErrors && isInInvalid && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Cannot be negative.
                        </p>
                      )}
                    </div>

                    {/* Avg Output Tokens */}
                    <div>
                      <label
                        htmlFor={`wl-out-${wl.id}`}
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Avg Output Tokens / Req
                        {inferred.has('avgOutputTokens') && (
                          <span className="ml-1.5 text-amber-700 dark:text-amber-400">
                            (Estimated)
                          </span>
                        )}
                      </label>
                      <input
                        id={`wl-out-${wl.id}`}
                        type="number"
                        min={0}
                        step={1}
                        value={wl.avgOutputTokens}
                        onChange={(e) =>
                          updateWorkload(wl.id, {
                            avgOutputTokens: Number(e.target.value),
                          })
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      {showErrors && isOutInvalid && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Cannot be negative.
                        </p>
                      )}
                    </div>

                    {/* Repeated Prefix % & Batch % stacked cleanly */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`wl-prefix-${wl.id}`}
                          title="Percentage of input tokens made up of repeated system prompts, instructions, or templates (used for prompt caching)."
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Prefix %
                        </label>
                        <input
                          id={`wl-prefix-${wl.id}`}
                          type="number"
                          min={0}
                          max={100}
                          value={wl.repeatedPrefixPct}
                          onChange={(e) =>
                            updateWorkload(wl.id, {
                              repeatedPrefixPct: Number(e.target.value),
                            })
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        {showErrors && isPrefixInvalid && (
                          <p className="mt-1 text-[11px] text-red-600">0–100%</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`wl-batch-${wl.id}`}
                          title="Percentage of requests that can tolerate up to a 24-hour asynchronous SLA (used for Batch API discounts)."
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Batch %
                        </label>
                        <input
                          id={`wl-batch-${wl.id}`}
                          type="number"
                          min={0}
                          max={100}
                          value={wl.batchEligiblePct}
                          onChange={(e) =>
                            updateWorkload(wl.id, {
                              batchEligiblePct: Number(e.target.value),
                            })
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        {showErrors && isBatchInvalid && (
                          <p className="mt-1 text-[11px] text-red-600">0–100%</p>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: CONSOLIDATED SUMMARY, ROUTING ASSUMPTION & CONFIRMATION */}
      {workloads.length > 0 && (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-6 md:grid-cols-12 md:items-center">
            <div className="md:col-span-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Consolidated Stack Volume
              </div>
              <div className="mt-2 grid grid-cols-3 gap-4 font-mono text-sm">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Workloads</div>
                  <div className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-50">
                    {workloads.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Requests/mo</div>
                  <div className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-50">
                    {totals.requests.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Total Tokens</div>
                  <div className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-50">
                    {((totals.inputTokens + totals.outputTokens) / 1_000_000).toFixed(1)}M
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 md:col-span-4 md:border-t-0 md:border-l md:pl-6 md:pt-0 dark:border-slate-800">
              <label
                htmlFor="routing-split-slider"
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <span>Intelligent Routing Split (Simple Traffic)</span>
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                  {routingSimplePct}% / {100 - routingSimplePct}%
                </span>
              </label>
              <input
                id="routing-split-slider"
                type="range"
                min={0}
                max={90}
                step={5}
                value={routingSimplePct}
                onChange={(e) => onChangeRoutingSplit(Number(e.target.value))}
                className="mt-2 w-full accent-blue-700"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Assumed share of non-batch interactive calls routed to smaller models when quality allows.
              </p>
            </div>

            <div className="md:col-span-3 md:text-right">
              <button
                type="button"
                onClick={handleConfirm}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 md:w-auto whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <span>Confirm & Calculate</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showErrors && validationErrors.length > 0 && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {validationErrors[0]}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
