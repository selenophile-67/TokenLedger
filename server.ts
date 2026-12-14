import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import {
  AI_INTAKE_RESPONSE_SCHEMA,
  AI_INTAKE_SYSTEM_PROMPT,
  buildIntakeUserPrompt,
} from './src/lib/ai/prompts.ts';
import { MAX_INTAKE_LENGTH, validateAndParseIntakeJson } from './src/lib/ai/schema.ts';
import {
  DailySpendTracker,
  ESTIMATED_MAX_CALL_COST_USD,
  SlidingWindowRateLimiter,
} from './src/lib/security/abuse-protection.ts';
import { sendReportConfirmationEmail } from './src/lib/email/send-report.ts';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

const intakeLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);
const leadLimiter = new SlidingWindowRateLimiter(15, 15 * 60 * 1000);
const spendTracker = new DailySpendTracker();

function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } | null {
  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      'utf8'
    );
    const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
    if (parsed.projectId && parsed.firestoreDatabaseId) {
      return {
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
    }
  } catch {
    // Ignore if missing
  }
  return null;
}

const firebaseCfg = loadFirebaseConfig();

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getAppOrigin(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

interface FirestorePublicSummary {
  id: string;
  title: string;
  originalMonthlySpend: number;
  optimizedMonthlySpend: number;
  monthlySavings: number;
  annualSavings: number;
  savingsPercentage: number;
}

function readFsNumber(field: Record<string, unknown> | undefined): number {
  if (!field) return 0;
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue === 'string') return Number(field.integerValue) || 0;
  if (typeof field.integerValue === 'number') return field.integerValue;
  return 0;
}

async function fetchPublicReportSummary(reportId: string): Promise<FirestorePublicSummary | null> {
  if (!firebaseCfg || !/^[a-zA-Z0-9_-]{8,64}$/.test(reportId)) {
    return null;
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseCfg.projectId
    )}/databases/${encodeURIComponent(
      firebaseCfg.firestoreDatabaseId
    )}/documents/public_reports/${encodeURIComponent(reportId)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = (await res.json()) as {
      fields?: Record<string, Record<string, unknown>>;
    };
    const f = doc.fields;
    if (!f) return null;
    return {
      id: reportId,
      title: String(f.title?.stringValue || 'LLM Cost Optimization Report'),
      originalMonthlySpend: readFsNumber(f.originalMonthlySpend),
      optimizedMonthlySpend: readFsNumber(f.optimizedMonthlySpend),
      monthlySavings: readFsNumber(f.monthlySavings),
      annualSavings: readFsNumber(f.annualSavings),
      savingsPercentage: readFsNumber(f.savingsPercentage),
    };
  } catch {
    return null;
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatUsd(val: number): string {
  return val.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Plain-English AI Workload Intake
const IntakeRequestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, 'Please describe your LLM workload in at least 10 characters.')
    .max(
      MAX_INTAKE_LENGTH,
      `Description must be ${MAX_INTAKE_LENGTH.toLocaleString()} characters or fewer.`
    ),
});

app.post('/api/intake', async (req, res) => {
  const ip = getClientIp(req);
  const rate = intakeLimiter.check(ip);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many AI extraction requests. Try again in ${rate.retryAfterSec}s or enter workloads manually below.`,
    });
    return;
  }

  const parsedBody = IntakeRequestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_INPUT',
      error: parsedBody.error.issues[0]?.message || 'Invalid workload description.',
    });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      ok: false,
      code: 'AI_UNAVAILABLE',
      error:
        'AI workload extraction is currently unavailable. Use the manual workload builder below to calculate costs.',
    });
    return;
  }

  const reserved = spendTracker.reserveForCall(ESTIMATED_MAX_CALL_COST_USD);
  if (!reserved) {
    res.status(429).json({
      ok: false,
      code: 'DAILY_SPEND_CAP_REACHED',
      error:
        'The $5.00 daily AI intake budget has been reached. Manual workload entry remains 100% available below.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18_000);

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: buildIntakeUserPrompt(parsedBody.data.description),
        config: {
          systemInstruction: AI_INTAKE_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: AI_INTAKE_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          abortSignal: controller.signal,
        },
      });
    } finally {
      clearTimeout(timeoutId);
    }

    const promptTokens = response.usageMetadata?.promptTokenCount ?? 800;
    const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 400;
    spendTracker.settleCall(ESTIMATED_MAX_CALL_COST_USD, promptTokens, outputTokens);

    const validated = validateAndParseIntakeJson(response.text ?? '');
    if (!validated.ok) {
      res.status(422).json({
        ok: false,
        code: 'SCHEMA_VALIDATION_FAILED',
        error: validated.error,
      });
      return;
    }

    res.json({
      ok: true,
      workloads: validated.mappedWorkloads,
      overallConfidence: validated.data.overallConfidence,
      globalNotes: validated.data.globalNotes,
    });
  } catch (err) {
    spendTracker.releaseReservation(ESTIMATED_MAX_CALL_COST_USD);
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'AI extraction timed out. Your description is preserved; retry or add workloads manually.'
        : 'AI extraction encountered an upstream error. Your description is preserved; continue using manual entry below.';
    res.status(502).json({
      ok: false,
      code: 'AI_UPSTREAM_ERROR',
      error: msg,
    });
  }
});

// Lead Capture & Transactional Confirmation Email
const LeadRequestSchema = z.object({
  reportId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{8,64}$/, 'Invalid report ID.'),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  companyName: z.string().trim().max(120).optional(),
  jobRole: z.string().trim().max(100).optional(),
  spendingBand: z.string().trim().max(60).optional(),
  priceAlertsOptIn: z.boolean().default(false),
  consultationRequested: z.boolean().default(false),
  consentAccepted: z.literal(true, {
    error: 'Please acknowledge report storage consent before saving.',
  }),
  reportTitle: z.string().trim().min(1).max(140),
  originalMonthlySpend: z.number().nonnegative(),
  optimizedMonthlySpend: z.number().nonnegative(),
  monthlySavings: z.number().nonnegative(),
  annualSavings: z.number().nonnegative(),
  savingsPercentage: z.number().min(0).max(100),
  topRecommendation: z.string().trim().max(300),
});

app.post('/api/leads', async (req, res) => {
  const ip = getClientIp(req);
  const rate = leadLimiter.check(ip);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      ok: false,
      error: `Too many requests. Please wait ${rate.retryAfterSec}s before trying again.`,
    });
    return;
  }

  const parsed = LeadRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid lead submission payload.',
    });
    return;
  }

  const data = parsed.data;
  const origin = getAppOrigin(req);
  const reportUrl = `${origin}/report/${encodeURIComponent(data.reportId)}`;

  const emailResult = await sendReportConfirmationEmail({
    toEmail: data.email,
    reportUrl,
    reportTitle: data.reportTitle,
    originalMonthlySpend: data.originalMonthlySpend,
    optimizedMonthlySpend: data.optimizedMonthlySpend,
    monthlySavings: data.monthlySavings,
    annualSavings: data.annualSavings,
    savingsPercentage: data.savingsPercentage,
    topRecommendation: data.topRecommendation,
    priceAlertsOptIn: data.priceAlertsOptIn,
  });

  res.json({
    ok: true,
    reportUrl,
    emailSent: emailResult.sent,
    emailMessage: emailResult.message,
  });
});

// Privacy-conscious funnel analytics endpoint (no PII stored)
const AnalyticsEventSchema = z.object({
  event: z.enum([
    'landing_visit',
    'workload_started',
    'workload_added',
    'ai_intake_attempted',
    'ai_intake_success',
    'manual_fallback_used',
    'report_generated',
    'report_saved',
    'share_url_opened',
    'email_signup_completed',
    'high_savings_lead_identified',
    'consultation_cta_clicked',
    'price_alert_subscribed',
  ]),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

app.post('/api/events', (req, res) => {
  const parsed = AnalyticsEventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false });
    return;
  }
  // Structured non-PII metric log
  console.info(
    JSON.stringify({
      type: 'product_event',
      event: parsed.data.event,
      meta: parsed.data.meta ?? {},
      ts: new Date().toISOString(),
    })
  );
  res.json({ ok: true });
});

// Dynamic Open Graph SVG Image for Shareable Reports
app.get(['/api/og/:id', '/api/og/:id.svg'], async (req, res) => {
  const reportId = req.params.id.replace(/\.svg$/, '');
  const summary = await fetchPublicReportSummary(reportId);

  const annualSavingsText = summary
    ? `${formatUsd(summary.annualSavings)}/yr`
    : 'Save up to 65%';
  const monthlySavingsText = summary
    ? `${formatUsd(summary.monthlySavings)}/mo (${summary.savingsPercentage.toFixed(0)}% reduction)`
    : 'Deterministic LLM API Cost Audit';
  const currentSpendText = summary ? formatUsd(summary.originalMonthlySpend) : '—';
  const optimizedSpendText = summary ? formatUsd(summary.optimizedMonthlySpend) : '—';
  const reportTitle = summary
    ? summary.title.slice(0, 56)
    : 'TokenLedger LLM API Optimization Report';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="48" y="48" width="1104" height="534" rx="20" fill="#0b1220" stroke="#334155" stroke-width="2"/>
  <text x="96" y="122" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" fill="#f8fafc">TokenLedger</text>
  <text x="275" y="122" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" fill="#94a3b8">· by Meterline</text>
  <text x="96" y="176" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="500" fill="#cbd5e1">${escapeXml(reportTitle)}</text>
  <text x="96" y="255" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="600" fill="#4ade80">POTENTIAL ANNUAL SAVINGS</text>
  <text x="96" y="352" font-family="system-ui, -apple-system, sans-serif" font-size="92" font-weight="800" fill="#22c55e">${escapeXml(annualSavingsText)}</text>
  <text x="96" y="405" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="500" fill="#e2e8f0">${escapeXml(monthlySavingsText)}</text>
  <rect x="96" y="446" width="480" height="96" rx="12" fill="#111c33" stroke="#1e293b" stroke-width="1.5"/>
  <text x="124" y="484" font-family="system-ui, -apple-system, sans-serif" font-size="18" fill="#94a3b8">Current Monthly Spend</text>
  <text x="124" y="524" font-family="monospace" font-size="32" font-weight="700" fill="#f8fafc">${escapeXml(currentSpendText)}/mo</text>
  <rect x="612" y="446" width="480" height="96" rx="12" fill="#0f291e" stroke="#166534" stroke-width="1.5"/>
  <text x="640" y="484" font-family="system-ui, -apple-system, sans-serif" font-size="18" fill="#86efac">Optimized Monthly Spend</text>
  <text x="640" y="524" font-family="monospace" font-size="32" font-weight="700" fill="#4ade80">${escapeXml(optimizedSpendText)}/mo</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(svg);
});

async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distIndex);
  let vite: Awaited<ReturnType<typeof import('vite').createServer>> | null = null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
  }

  // Dynamic OG injection for /report/:id and SPA fallback for all client routes
  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }

    try {
      const templatePath = isProd
        ? distIndex
        : path.resolve(process.cwd(), 'index.html');
      let html = fs.readFileSync(templatePath, 'utf8');

      const reportMatch = req.path.match(/^\/report\/([a-zA-Z0-9_-]{8,64})$/);
      if (reportMatch) {
        const reportId = reportMatch[1];
        const summary = await fetchPublicReportSummary(reportId);
        const origin = getAppOrigin(req);
        const pageUrl = `${origin}/report/${encodeURIComponent(reportId)}`;
        const ogImageUrl = `${origin}/api/og/${encodeURIComponent(reportId)}.svg`;

        const ogTitle = summary
          ? `Save ${formatUsd(summary.annualSavings)}/yr on LLM APIs — TokenLedger Report`
          : 'TokenLedger LLM Cost Optimization Report';
        const ogDesc = summary
          ? `Cut monthly LLM spend from ${formatUsd(summary.originalMonthlySpend)} to ${formatUsd(summary.optimizedMonthlySpend)} (${summary.savingsPercentage.toFixed(0)}% savings) via verified model tiers, caching, batching & routing.`
          : 'View a deterministic multi-provider LLM API cost optimization breakdown.';

        const safeTitle = escapeXml(ogTitle);
        const safeDesc = escapeXml(ogDesc);

        html = html
          .replace(/<title>.*?<\/title>/, `<title>${safeTitle}</title>`)
          .replace(
            /<meta name="description" content=".*?" \/>/,
            `<meta name="description" content="${safeDesc}" />`
          )
          .replace(
            /<meta property="og:title" content=".*?" \/>/,
            `<meta property="og:title" content="${safeTitle}" />`
          )
          .replace(
            /<meta property="og:description" content=".*?" \/>/,
            `<meta property="og:description" content="${safeDesc}" />`
          )
          .replace(
            '</head>',
            `  <meta property="og:url" content="${escapeXml(pageUrl)}" />\n    <meta property="og:image" content="${escapeXml(ogImageUrl)}" />\n    <meta property="og:image:type" content="image/svg+xml" />\n    <meta name="twitter:title" content="${safeTitle}" />\n    <meta name="twitter:description" content="${safeDesc}" />\n    <meta name="twitter:image" content="${escapeXml(ogImageUrl)}" />\n  </head>`
          );
      }

      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    } catch (err) {
      next(err);
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TokenLedger server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
