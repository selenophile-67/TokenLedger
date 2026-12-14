import React, { Component, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { LandingPage } from './components/landing/LandingPage';
import { WorkloadAnalyzer } from './components/analyzer/WorkloadAnalyzer';
import { ResultsDashboard } from './components/results/ResultsDashboard';
import { runCostOptimizationEngine } from './lib/calculator/cost-engine';
import {
  loadPublicReport,
  type StoredPublicReport,
} from './lib/firebase/client';
import {
  SAMPLE_WORKLOADS,
  createEmptyWorkload,
  loadPersistedAnalyzerState,
  loadThemePreference,
  savePersistedAnalyzerState,
  saveThemePreference,
  trackEvent,
} from './lib/storage/workloads';
import type { CostOptimizationReport, WorkloadInput } from './types/optimizer';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Reload the page to restore your saved workloads from local storage.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Return Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());

  const initialPersisted = loadPersistedAnalyzerState();
  const [workloads, setWorkloads] = useState<WorkloadInput[]>(() =>
    initialPersisted.workloads.length > 0
      ? initialPersisted.workloads
      : [createEmptyWorkload(1)]
  );
  const [routingSimplePct, setRoutingSimplePct] = useState<number>(
    initialPersisted.routingSimplePct
  );
  const [naturalLanguageDraft, setNaturalLanguageDraft] = useState<string>(
    initialPersisted.naturalLanguageDraft
  );

  // Confirmed report state (computed only after user confirms valid workloads)
  const [confirmedReport, setConfirmedReport] = useState<CostOptimizationReport | null>(
    null
  );
  const [savedReportId, setSavedReportId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'builder' | 'results'>('builder');

  // Shared public report route state (/report/:id)
  const [publicReportLoading, setPublicReportLoading] = useState(false);
  const [publicReportError, setPublicReportError] = useState<string | null>(null);
  const [loadedPublicReport, setLoadedPublicReport] =
    useState<StoredPublicReport | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    savePersistedAnalyzerState({
      workloads,
      routingSimplePct,
      naturalLanguageDraft,
    });
  }, [workloads, routingSimplePct, naturalLanguageDraft]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route === '/') {
      trackEvent('landing_visit');
    }
  }, [route]);

  useEffect(() => {
    const match = route.match(/^\/report\/([a-zA-Z0-9_-]{8,64})$/);
    if (!match) {
      setLoadedPublicReport(null);
      setPublicReportError(null);
      return;
    }

    const reportId = match[1];
    let cancelled = false;
    setPublicReportLoading(true);
    setPublicReportError(null);
    trackEvent('share_url_opened', { reportId });

    loadPublicReport(reportId)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setPublicReportError('Report not found or no longer available.');
          setLoadedPublicReport(null);
        } else {
          setLoadedPublicReport(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicReportError('Could not load this shared report.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPublicReportLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  const navigate = (path: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartAnalyze = (loadSample = false) => {
    if (loadSample) {
      setWorkloads(SAMPLE_WORKLOADS);
    }
    setViewMode('builder');
    navigate('/analyze');
  };

  const handleConfirmAndCalculate = () => {
    const report = runCostOptimizationEngine(workloads, { routingSimplePct });
    setConfirmedReport(report);
    setSavedReportId(null);
    setViewMode('results');
    trackEvent('report_generated', {
      workloads: workloads.length,
      monthlySavings: Math.round(report.monthlySavings),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isReportRoute = /^\/report\/[a-zA-Z0-9_-]{8,64}$/.test(route);
  const isAnalyzeRoute = route === '/analyze';

  return (
    <AppErrorBoundary>
      <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Navbar currentRoute={route} onNavigate={navigate} />

        <div className="flex-1">
          {isReportRoute ? (
            publicReportLoading ? (
              <div className="mx-auto flex max-w-3xl flex-col items-center justify-center px-4 py-24 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                  Loading shared cost optimization report…
                </p>
              </div>
            ) : publicReportError || !loadedPublicReport ? (
              <div className="mx-auto max-w-xl px-4 py-20 text-center">
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                  Report unavailable
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  {publicReportError || 'No cost report exists at this URL.'}
                </p>
                <button
                  type="button"
                  onClick={() => handleStartAnalyze(false)}
                  className="mt-6 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Analyze Your Own LLM Stack
                </button>
              </div>
            ) : (
              <ResultsDashboard
                report={loadedPublicReport.reportPayload}
                workloads={loadedPublicReport.workloads}
                publicReportId={loadedPublicReport.id}
                isPublicReadOnly
                onReportSaved={() => {}}
                onAnalyzeOwnStack={() => handleStartAnalyze(false)}
                onTrackEvent={(e, m) => trackEvent(e, m)}
              />
            )
          ) : isAnalyzeRoute ? (
            viewMode === 'results' && confirmedReport ? (
              <ResultsDashboard
                report={confirmedReport}
                workloads={workloads}
                publicReportId={savedReportId}
                onReportSaved={(newId) => {
                  setSavedReportId(newId);
                  window.history.replaceState({}, '', `/report/${newId}`);
                }}
                onBackToEdit={() => setViewMode('builder')}
                onTrackEvent={(e, m) => trackEvent(e, m)}
              />
            ) : (
              <WorkloadAnalyzer
                workloads={workloads}
                routingSimplePct={routingSimplePct}
                naturalLanguageDraft={naturalLanguageDraft}
                onChangeWorkloads={(next) => {
                  setWorkloads(next);
                  setConfirmedReport(null);
                  setSavedReportId(null);
                }}
                onChangeRoutingSplit={(pct) => {
                  setRoutingSimplePct(pct);
                  setConfirmedReport(null);
                }}
                onChangeDraft={setNaturalLanguageDraft}
                onConfirmAndCalculate={handleConfirmAndCalculate}
                onTrackEvent={(e, m) => trackEvent(e, m)}
              />
            )
          ) : (
            <LandingPage onStartAnalyze={handleStartAnalyze} />
          )}
        </div>

        <Footer
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          onNavigate={navigate}
        />
      </div>
    </AppErrorBoundary>
  );
}
