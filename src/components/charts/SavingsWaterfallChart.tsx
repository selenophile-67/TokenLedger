import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CostOptimizationReport } from '../../types/optimizer';

interface SavingsWaterfallChartProps {
  report: CostOptimizationReport;
}

interface WaterfallDatum {
  name: string;
  base: number;
  value: number;
  actualTotal: number;
  kind: 'baseline' | 'reduction' | 'optimized' | 'committed';
  description: string;
}

function fmtUsd(val: number): string {
  return val.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

export const SavingsWaterfallChart: React.FC<SavingsWaterfallChartProps> = ({
  report,
}) => {
  const data = useMemo<WaterfallDatum[]>(() => {
    const baseline = report.originalMonthlySpend;
    const d1 = report.leverTotals.modelDowngrade;
    const d2 = report.leverTotals.promptCaching;
    const d3 = report.leverTotals.batchProcessing;
    const d4 = report.leverTotals.intelligentRouting;

    const after1 = Math.max(0, baseline - d1);
    const after2 = Math.max(0, after1 - d2);
    const after3 = Math.max(0, after2 - d3);
    const after4 = Math.max(0, after3 - d4);

    return [
      {
        name: 'Current',
        base: 0,
        value: baseline,
        actualTotal: baseline,
        kind: 'baseline',
        description: `Baseline monthly spend across ${report.workloadResults.length} workload(s).`,
      },
      {
        name: 'Downgrade',
        base: after1,
        value: d1,
        actualTotal: d1,
        kind: 'reduction',
        description: 'Right-sizing models that satisfy your task quality tier.',
      },
      {
        name: 'Caching',
        base: after2,
        value: d2,
        actualTotal: d2,
        kind: 'reduction',
        description: 'Prompt caching on the selected model for repeated prefixes.',
      },
      {
        name: 'Batch API',
        base: after3,
        value: d3,
        actualTotal: d3,
        kind: 'reduction',
        description: '24-hour asynchronous batch discount on non-cached eligible volume.',
      },
      {
        name: 'Routing',
        base: after4,
        value: d4,
        actualTotal: d4,
        kind: 'reduction',
        description: `Routing ${report.options.routingSimplePct}% of remaining interactive requests to smaller models.`,
      },
      {
        name: 'Optimized',
        base: 0,
        value: report.optimizedMonthlySpend,
        actualTotal: report.optimizedMonthlySpend,
        kind: 'optimized',
        description: 'Net monthly spend after all non-overlapping core optimizations.',
      },
      {
        name: 'With Meterline',
        base: 0,
        value: report.spendWithCommittedCapacity,
        actualTotal: report.spendWithCommittedCapacity,
        kind: 'committed',
        description:
          'Illustrative spend including Meterline committed capacity (-20% off applicable optimized spend).',
      },
    ];
  }, [report]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            Sequential Savings Waterfall
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Each optimization lever runs sequentially against the remaining eligible cost base to prevent double-counting.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Committed capacity shown separately
        </div>
      </div>

      <div
        className="mt-6 h-72 w-full"
        role="img"
        aria-label={`Waterfall chart reducing monthly spend from ${fmtUsd(report.originalMonthlySpend)} to ${fmtUsd(report.optimizedMonthlySpend)}, and ${fmtUsd(report.spendWithCommittedCapacity)} with Meterline committed capacity.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 12, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fill: '#64748b', fontSize: 12 }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
              tick={{ fill: '#64748b', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const d = payload[0].payload as WaterfallDatum;
                return (
                  <div className="max-w-xs rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
                    <div className="font-semibold text-slate-900 dark:text-slate-50">
                      {d.name}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {d.kind === 'reduction' ? `-${fmtUsd(d.actualTotal)}/mo` : `${fmtUsd(d.actualTotal)}/mo`}
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">
                      {d.description}
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="value" stackId="wf" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((entry) => {
                let fill = '#334155';
                if (entry.kind === 'reduction') fill = '#16a34a';
                if (entry.kind === 'optimized') fill = '#1d4ed8';
                if (entry.kind === 'committed') fill = '#0f766e';
                return <Cell key={entry.name} fill={fill} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-700" aria-hidden="true" />
          Baseline Spend
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-green-600" aria-hidden="true" />
          Sequential Savings Lever
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" aria-hidden="true" />
          Optimized Spend
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
          With Meterline (-20% Committed)
        </span>
      </div>
    </div>
  );
};
