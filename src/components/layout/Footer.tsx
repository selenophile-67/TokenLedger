import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface FooterProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  theme,
  onToggleTheme,
  onNavigate,
}) => {
  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 no-print">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
            TokenLedger
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            A free LLM API cost optimization tool by Meterline · Deterministic pricing verified 2026-12-14.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
          <button
            type="button"
            onClick={() => onNavigate('/analyze')}
            className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
          >
            Cost Analyzer
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('/');
              setTimeout(() => {
                document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
            }}
            className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
          >
            FAQ & Methodology
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 whitespace-nowrap"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark theme</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Light theme</span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
};
