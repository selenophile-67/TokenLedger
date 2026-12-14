# Model Quality Tiers by Task Type

TokenLedger maps every model in `src/lib/models/catalog.ts` into task-specific quality tiers (`frontier`, `mid_tier`, `economical`, or `null` when excluded for a task). Model downgrade recommendations strictly respect the user's selected quality requirement (`Must stay frontier`, `Good enough is fine`, `Cheapest that works`).

## Evidence Sources
- **LMSYS Chatbot Arena Leaderboard:** https://lmarena.ai (overall chat & instruction following)
- **SWE-bench Verified:** https://www.swebench.com (agentic coding & patch generation)
- **Artificial Analysis Intelligence & Speed Index:** https://artificialanalysis.ai (cross-provider benchmark & throughput comparison)
- **Official Provider Documentation:** OpenAI (`platform.openai.com/docs/models`), Anthropic (`docs.anthropic.com`), Google (`ai.google.dev/gemini-api/docs/models`), Mistral (`docs.mistral.ai`), DeepSeek (`api-docs.deepseek.com`), Groq (`console.groq.com/docs/models`)

## Quality Tier Matrix

| Model | Provider | Chat | Classification / Extraction | Summarization | Code Generation | RAG / Q&A | Agentic / Multi-step |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GPT-4o** | OpenAI | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **GPT-4.1** | OpenAI | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **GPT-4.1 mini** | OpenAI | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier |
| **GPT-4o mini** | OpenAI | Economical | Economical | Economical | Economical | Economical | *Excluded* |
| **GPT-4.1 nano** | OpenAI | Economical | Economical | Economical | *Excluded* | Economical | *Excluded* |
| **Claude Opus 5.5** | Anthropic | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **Claude Sonnet 5.5** | Anthropic | Mid-tier | Mid-tier | Mid-tier | **Frontier** | Mid-tier | Mid-tier |
| **Claude Haiku 5.5** | Anthropic | Economical | Economical | Economical | Economical | Economical | *Excluded* |
| **Gemini 2.5 Pro** | Google | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **Gemini 2.5 Flash** | Google | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier |
| **Gemini 2.5 Flash-Lite** | Google | Economical | Economical | Economical | *Excluded* | Economical | *Excluded* |
| **Mistral Large** | Mistral | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **Mistral Small** | Mistral | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier |
| **Ministral 8B** | Mistral | Economical | Economical | Economical | *Excluded* | Economical | *Excluded* |
| **DeepSeek V4 Pro** | DeepSeek | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| **DeepSeek Flash (Peak)** | DeepSeek | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier |
| **DeepSeek Flash (Off-Peak)** | DeepSeek | Economical | Economical | Economical | Economical | Economical | *Excluded* |
| **Qwen 3.8 27B** | Groq | Mid-tier | **Frontier** | Mid-tier | Mid-tier | Mid-tier | Mid-tier |
| **Llama 3.3 70B Versatile** | Groq | Mid-tier | Mid-tier | Mid-tier | Mid-tier | Mid-tier | *Excluded* |
| **Llama 3.1 8B Instant** | Groq | Economical | Economical | Economical | *Excluded* | Economical | *Excluded* |

## Engineering Judgments & Guardrails

1. **Excluding 8B/Nano/Lite Tiers from Agentic Tool Loops (`agentic_multi_step: null`):** Multi-step tool-calling pipelines compound error rates across turns (e.g., 90% per-step reliability over 6 steps yields 53% end-to-end success). Even under `Cheapest that works`, TokenLedger excludes ultra-small models (`gpt-4o-mini`, `gpt-4.1-nano`, `claude-haiku-5-5`, `gemini-2.5-flash-lite`, `ministral-8b-latest`, `llama-3.1-8b-instant`) from autonomous agentic loops so teams are not pushed into silent failure loops.
2. **Excluding Nano/8B/Flash-Lite from Standalone Code Generation (`code_generation: null`):** Ultra-lightweight models show substantial drop-offs on multi-file SWE-bench tasks compared to mid-tier or coding-specialized models (`claude-sonnet-5-5`, `gpt-4.1-mini`, `deepseek-flash`).
3. **Claude Sonnet 5.5 Promoted to Frontier for Code Generation:** Per SWE-bench Verified and Anthropic coding benchmarks, Sonnet-class models achieve frontier-equivalent coding accuracy while costing half as much as Opus-class models.
4. **Qwen 3.8 27B Classified Mid-tier for Chat / Frontier for Classification:** While Qwen 3.8 27B matches proprietary frontier accuracy on constrained JSON classification/extraction, open-ended creative chat and long-horizon coding remain below flagship proprietary frontier models.
