# Official Model Pricing Sources

All prices below are expressed in **USD per 1,000,000 (1M) tokens** and are codified in `src/lib/models/catalog.ts` (`CATALOG_VERSION = "2026-12-14-v1"`). Features not officially verified for a given SKU are explicitly marked unavailable and excluded by the cost engine.

## OpenAI
- **GPT-4o (`gpt-4o`)**: input $2.50 / output $10.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-14.
- **GPT-4.1 (`gpt-4.1`)**: input $2.00 / output $8.00 per 1M tokens — https://platform.openai.com/docs/pricing — checked 2026-12-14.
- **GPT-4.1 mini (`gpt-4.1-mini`)**: input $0.40 / output $1.60 per 1M tokens — https://platform.openai.com/docs/pricing — checked 2026-12-14.
- **GPT-4o mini (`gpt-4o-mini`)**: input $0.15 / output $0.60 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-14.
- **GPT-4.1 nano (`gpt-4.1-nano`)**: input $0.10 / output $0.40 per 1M tokens — https://platform.openai.com/docs/pricing — checked 2026-12-14.
- **Prompt Caching**: Automatic prefix caching (>= 1,024 tokens, no write surcharge): GPT-4o $1.25 read (50% off), GPT-4o-mini $0.075 read (50% off), GPT-4.1 $0.50 read (75% off), GPT-4.1-mini $0.10 read (75% off), GPT-4.1-nano $0.025 read (75% off) — https://platform.openai.com/docs/pricing — checked 2026-12-14.
- **Batch API**: Flat 50% discount on standard input/output rates for 24-hour asynchronous jobs — https://openai.com/api/pricing — checked 2026-12-14.

## Anthropic
- **Claude Opus 5.5 (`claude-opus-5-5`)**: input $4.00 / output $20.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-14.
- **Claude Sonnet 5.5 (`claude-sonnet-5-5`)**: input $2.00 / output $10.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-14.
- **Claude Haiku 5.5 (`claude-haiku-5-5`)**: input $0.10 / output $0.50 per 1M tokens (standard tier <= 100k context) — https://www.anthropic.com/pricing — checked 2026-12-14.
- **Prompt Caching**: 5-min TTL cache write 1.25x input; cache read: Opus 5.5 $0.20 (0.05x, min 1,024 tokens), Sonnet 5.5 $0.10 (0.05x, min 1,024 tokens), Haiku 5.5 $0.01 (0.10x, min 2,048 tokens) — https://www.anthropic.com/pricing — checked 2026-12-14.
- **Batch API**: Flat 50% discount via Message Batches API — https://www.anthropic.com/pricing — checked 2026-12-14.

## Google Gemini
- **Gemini 2.5 Pro (`gemini-2.5-pro`)**: input $1.25 / output $10.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-14.
- **Gemini 2.5 Flash (`gemini-2.5-flash`)**: input $0.30 / output $2.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-14.
- **Gemini 2.5 Flash-Lite (`gemini-2.5-flash-lite`)**: input $0.10 / output $0.40 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-14.
- **Context Caching**: Read rate 25% of standard input ($0.3125 Pro, $0.075 Flash, $0.025 Flash-Lite) plus explicit storage fee ($4.50/1M/hr Pro min 4,096 tokens; $1.00/1M/hr Flash/Flash-Lite min 1,024 tokens) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-14.
- **Batch API**: 50% discount on standard input/output rates — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-14.

## Mistral
- **Mistral Large (`mistral-large-latest`)**: input $0.70 / output $2.10 per 1M tokens — https://docs.mistral.ai/platform/pricing — checked 2026-12-14.
- **Mistral Small (`mistral-small-latest`)**: input $0.15 / output $0.60 per 1M tokens — https://docs.mistral.ai/platform/pricing — checked 2026-12-14.
- **Ministral 8B (`ministral-8b-latest`)**: input $0.10 / output $0.10 per 1M tokens — https://docs.mistral.ai/platform/pricing — checked 2026-12-14.
- **Prompt Caching**: Unavailable / unverified in catalog (`cachingSupported: false`).
- **Batch API**: 50% discount on standard input/output rates — https://docs.mistral.ai/platform/pricing — checked 2026-12-14.

## DeepSeek
- **DeepSeek V4 Pro Peak (`deepseek-v4-pro`)**: input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-14.
- **DeepSeek Flash Peak (`deepseek-flash`)**: input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-14.
- **DeepSeek Flash Off-Peak (`deepseek-flash-offpeak`)**: input $0.15 / output $0.60 per 1M tokens (outside peak UTC windows) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-14.
- **Prompt Caching**: Automatic context caching hit rates: V4 Pro Peak $0.044/1M, Flash Peak $0.006/1M, Flash Off-Peak $0.003/1M — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-14.
- **Batch API**: Unavailable (`batchSupported: false`; DeepSeek uses Peak/Off-Peak time windows rather than a separate Batch API SKU) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-14.

## Groq (Hosted Open-Weight)
- **Qwen 3.8 27B (`qwen-3.8-27b-groq`)**: input $0.80 / output $4.00 per 1M tokens — https://groq.com/pricing — checked 2026-12-14.
- **Llama 3.3 70B Versatile (`llama-3.3-70b-versatile`)**: input $0.59 / output $0.79 per 1M tokens — https://groq.com/pricing — checked 2026-12-14.
- **Llama 3.1 8B Instant (`llama-3.1-8b-instant`)**: input $0.05 / output $0.08 per 1M tokens — https://groq.com/pricing — checked 2026-12-14.
- **Prompt Caching & Batch API**: Marked unavailable (`cachingSupported: false`, `batchSupported: false`) because uniform per-SKU caching/batch multipliers were not verified across all Groq endpoints as of 2026-12-14.
