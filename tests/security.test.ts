import { describe, expect, it } from 'vitest';
import {
  DailySpendTracker,
  SlidingWindowRateLimiter,
} from '../src/lib/security/abuse-protection';
import { buildReportEmailHtml } from '../src/lib/email/send-report';

describe('Abuse Protection, Spend Cap & Privacy', () => {
  it('1. enforces per-IP sliding-window rate limits', () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const t0 = 1_000_000;
    expect(limiter.check('1.2.3.4', t0).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', t0 + 1000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', t0 + 2000).allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4', t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    // After window passes, requests succeed again
    expect(limiter.check('1.2.3.4', t0 + 61_000).allowed).toBe(true);
  });

  it('2. enforces hard $5.00 daily LLM spend cap and resets on UTC midnight rollover', () => {
    const tracker = new DailySpendTracker(5.0, null);
    const day1 = new Date('2026-12-14T12:00:00Z');
    const day2 = new Date('2026-12-15T00:05:00Z');

    // Reserve and spend up to cap
    for (let i = 0; i < 4; i++) {
      expect(tracker.reserveForCall(1.25, day1)).toBe(true);
    }
    expect(tracker.getStatus(day1).capReached).toBe(true);
    expect(tracker.reserveForCall(0.01, day1)).toBe(false);

    // Next UTC day resets budget
    expect(tracker.getStatus(day2).capReached).toBe(false);
    expect(tracker.reserveForCall(0.015, day2)).toBe(true);
  });

  it('3. escapes HTML in transactional email templates to prevent XSS injection', () => {
    const html = buildReportEmailHtml({
      toEmail: 'dev@example.com',
      reportUrl: 'https://tokenledger.example/report/rep_12345678',
      reportTitle: '<script>alert(1)</script> Audit',
      originalMonthlySpend: 1200,
      optimizedMonthlySpend: 400,
      monthlySavings: 800,
      annualSavings: 9600,
      savingsPercentage: 66.7,
      topRecommendation: 'Switch <img src=x onerror=alert(1)> models',
      priceAlertsOptIn: true,
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
