import fs from 'fs';
import path from 'path';

export const DAILY_LLM_SPEND_CAP_USD = 5.0;
// Conservative per-call reservation before Gemini call, settled with actual usage after response
export const ESTIMATED_MAX_CALL_COST_USD = 0.015;
// Conservative Gemini Flash-class rate for server cap accounting ($0.50/1M in, $3.00/1M out)
const ACCOUNTING_INPUT_RATE_PER_1M = 0.5;
const ACCOUNTING_OUTPUT_RATE_PER_1M = 3.0;

interface RateLimitEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private store = new Map<string, RateLimitEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
  } {
    const cutoff = nowMs - this.windowMs;
    const entry = this.store.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldest = entry.timestamps[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.store.set(key, entry);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    entry.timestamps.push(nowMs);
    this.store.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - entry.timestamps.length),
      retryAfterSec: 0,
    };
  }
}

interface DailySpendState {
  dateUtc: string;
  spentUsd: number;
  reservedUsd: number;
  requestCount: number;
}

export class DailySpendTracker {
  private state: DailySpendState;
  private readonly capUsd: number;
  private readonly filePath: string | null;

  constructor(capUsd = DAILY_LLM_SPEND_CAP_USD, persistPath?: string | null) {
    this.capUsd = capUsd;
    this.filePath = persistPath === undefined ? path.resolve(process.cwd(), '.data/llm-spend.json') : persistPath;
    this.state = this.loadState(this.currentUtcDate());
  }

  private currentUtcDate(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }

  private loadState(todayUtc: string): DailySpendState {
    if (this.filePath) {
      try {
        if (fs.existsSync(this.filePath)) {
          const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as DailySpendState;
          if (parsed && parsed.dateUtc === todayUtc && typeof parsed.spentUsd === 'number') {
            return {
              dateUtc: todayUtc,
              spentUsd: Math.max(0, parsed.spentUsd),
              reservedUsd: 0, // clear stale in-flight reservations on boot
              requestCount: Math.max(0, parsed.requestCount || 0),
            };
          }
        }
      } catch {
        // Fall through to fresh state
      }
    }
    return { dateUtc: todayUtc, spentUsd: 0, reservedUsd: 0, requestCount: 0 };
  }

  private persistState(): void {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  private rollDayIfNeeded(now = new Date()): void {
    const today = this.currentUtcDate(now);
    if (this.state.dateUtc !== today) {
      this.state = { dateUtc: today, spentUsd: 0, reservedUsd: 0, requestCount: 0 };
      this.persistState();
    }
  }

  getStatus(now = new Date()): {
    dateUtc: string;
    spentUsd: number;
    remainingUsd: number;
    capUsd: number;
    capReached: boolean;
  } {
    this.rollDayIfNeeded(now);
    const totalCommitted = this.state.spentUsd + this.state.reservedUsd;
    return {
      dateUtc: this.state.dateUtc,
      spentUsd: Number(totalCommitted.toFixed(4)),
      remainingUsd: Number(Math.max(0, this.capUsd - totalCommitted).toFixed(4)),
      capUsd: this.capUsd,
      capReached: totalCommitted >= this.capUsd,
    };
  }

  reserveForCall(estimatedCostUsd = ESTIMATED_MAX_CALL_COST_USD, now = new Date()): boolean {
    this.rollDayIfNeeded(now);
    const projected = this.state.spentUsd + this.state.reservedUsd + estimatedCostUsd;
    if (projected > this.capUsd) {
      return false;
    }
    this.state.reservedUsd += estimatedCostUsd;
    this.state.requestCount += 1;
    this.persistState();
    return true;
  }

  settleCall(
    reservedCostUsd: number,
    promptTokens: number,
    outputTokens: number,
    now = new Date()
  ): void {
    this.rollDayIfNeeded(now);
    this.state.reservedUsd = Math.max(0, this.state.reservedUsd - reservedCostUsd);
    const actualCost =
      (Math.max(0, promptTokens) / 1_000_000) * ACCOUNTING_INPUT_RATE_PER_1M +
      (Math.max(0, outputTokens) / 1_000_000) * ACCOUNTING_OUTPUT_RATE_PER_1M;
    // Enforce minimum accounting floor of $0.0005 per completed call
    this.state.spentUsd += Math.max(0.0005, actualCost);
    this.persistState();
  }

  releaseReservation(reservedCostUsd: number, now = new Date()): void {
    this.rollDayIfNeeded(now);
    this.state.reservedUsd = Math.max(0, this.state.reservedUsd - reservedCostUsd);
    this.persistState();
  }
}
