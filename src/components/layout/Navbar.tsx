import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  currentRoute: string;
  onNavigate: (path: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, onNavigate }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleAnchor = (sectionId: string) => {
    setMobileOpen(false);
    if (currentRoute !== '/') {
      onNavigate('/');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95 no-print">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single text element Brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            onNavigate('/');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 dark:text-slate-50"
        >
          TokenLedger
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <a
            href="#how-it-works"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('how-it-works');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
          >
            How It Works
          </a>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('features');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
          >
            Features
          </a>
          <a
            href="#pricing"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('pricing');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
          >
            Pricing
          </a>
          <a
            href="#faq"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('faq');
            }}
            className="whitespace-nowrap shrink-0 hover:text-slate-900 hover:underline underline-offset-4 dark:hover:text-white"
          >
            FAQ
          </a>
        </nav>

        {/* Zone 3: Single Primary Action + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('/analyze');
            }}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Analyze My LLM Costs
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-900"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-slate-950">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700 dark:text-slate-200">
            <a
              href="#how-it-works"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('how-it-works');
              }}
              className="py-2 hover:text-slate-900 dark:hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('features');
              }}
              className="py-2 hover:text-slate-900 dark:hover:text-white"
            >
              Features
            </a>
            <a
              href="#pricing"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('pricing');
              }}
              className="py-2 hover:text-slate-900 dark:hover:text-white"
            >
              Pricing (Free)
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('faq');
              }}
              className="py-2 hover:text-slate-900 dark:hover:text-white"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate('/analyze');
              }}
              className="mt-1 w-full rounded-lg bg-blue-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Analyze My LLM Costs
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
