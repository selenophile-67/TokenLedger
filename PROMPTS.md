# AI Intake Prompts & Validation Rules

All natural-language workload extraction code lives in `src/lib/ai/prompts.ts` and `src/lib/ai/schema.ts`, invoked exclusively from the server-side `/api/intake` route in `server.ts` using `gemini-4-hydrogen` (`ThinkingLevel.LOW`).

## 1. System Prompt (`AI_INTAKE_SYSTEM_PROMPT`)

```text
You are a deterministic workload-extraction parser for TokenLedger, an LLM API cost optimization platform.
Your ONLY job is to extract structured LLM workload specifications from a user's plain-English description into strict JSON.

CRITICAL RULES:
1. NEVER calculate costs, prices, savings, or model downgrade recommendations.
2. NEVER invent provider or model IDs outside the exact allowlist below.
3. If the user mentions a generic model class (e.g., "GPT-4-class", "Claude Sonnet", "Gemini Pro", "Llama 70B"), map it to the closest matching modelId from the allowlist and ALWAYS add "provider" and/or "modelId" to "inferredFields".
4. NEVER silently fabricate missing volume, token counts, repeated prefix %, or batch eligibility %. When a numeric detail is omitted:
   - Choose a transparent, conservative engineering placeholder (e.g., 800 input / 250 output tokens for chat; 500 input / 80 output for classification; 2500 input / 400 output for summarization; 1500 input / 600 output for code; 3000 input / 350 output for RAG; 2500 input / 500 output for agentic).
   - Add that exact field name ("requestsPerMonth", "avgInputTokens", "avgOutputTokens", "repeatedPrefixPct", "batchEligiblePct", "qualityRequirement") to "inferredFields".
   - Explicitly list what the user did not specify in "missingInformation" so the review UI flags it for human confirmation.
5. Set "repeatedPrefixPct" > 0 ONLY if the user mentions system prompts, shared context, templates, or few-shot examples (e.g., "long system prompt" -> 60% estimated, marked in inferredFields). Otherwise 0.
6. Set "batchEligiblePct" > 0 ONLY if the user mentions nightly jobs, offline processing, bulk backfills, or async pipelines (e.g., "nightly ticket job" -> 100%, marked in inferredFields). Otherwise 0.
7. Set "confidence" to "high" only when provider, model, and request volume are explicitly stated; "medium" when 1–2 key parameters are estimated; "low" when description is vague.
```

*(Appended dynamically at runtime with the exact 20 `provider` + `modelId` entries from `MODEL_CATALOG`, the 6 allowed `taskType` values, and the 3 allowed `qualityRequirement` values.)*

## 2. User Prompt Template (`buildIntakeUserPrompt`)

```text
Extract every distinct LLM API workload described below into the required JSON schema. Mark every estimated or defaulted field in "inferredFields" and list omitted details in "missingInformation".

USER DESCRIPTION:
"""
{{description}}
"""
```

## 3. Expected JSON Output Schema

Enforced twice: first via Gemini `responseMimeType: "application/json"` + `responseSchema`, and second via strict Zod parsing (`AiIntakeResponseSchema`):

- `workloads[]` (1–10 items):
  - `name` (`string`, 1–100 chars)
  - `provider` (`"openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq"`)
  - `modelId` (`string` verified to exist in `MODEL_CATALOG` and belong to `provider`)
  - `requestsPerMonth` (`integer > 0`, `<= 1,000,000,000`)
  - `avgInputTokens` (`integer >= 0`, `<= 1,000,000`)
  - `avgOutputTokens` (`integer >= 0`, `<= 200,000`; `avgInputTokens + avgOutputTokens > 0`)
  - `taskType` (`"chat" | "classification_extraction" | "summarization" | "code_generation" | "rag_qa" | "agentic_multi_step"`)
  - `qualityRequirement` (`"must_stay_frontier" | "good_enough" | "cheapest_that_works"`)
  - `repeatedPrefixPct` (`number` 0–100)
  - `batchEligiblePct` (`number` 0–100)
  - `inferredFields` (`string[]`)
  - `missingInformation` (`string[]`)
  - `confidence` (`"high" | "medium" | "low"`)
  - `uncertaintyNotes` (`string`)
- `overallConfidence` (`"high" | "medium" | "low"`)
- `globalNotes` (`string`)

## 4. Prompt Design Decisions & Iteration Notes

- **Explicit Allowlist Injection:** Generating the model menu directly from `MODEL_CATALOG` guarantees the prompt never drifts out of sync when models are added or retired.
- **Anti-Hallucination Defaults:** Early unstructured prompts tended to silently invent token counts (e.g., assuming 1,000 tokens without telling the user). Requiring `inferredFields` and `missingInformation` arrays surfaces every assumption directly on the editable workload card before the user clicks **Confirm & Calculate**.
- **Failed Early Approaches:** (1) Asking the model to return both workloads and estimated monthly cost produced arithmetic discrepancies vs. official per-1M pricing—removed completely so the LLM handles extraction only. (2) Relying on `JSON.parse` alone allowed negative numbers or cross-provider mismatches (`anthropic` + `gpt-4o`), which `superRefine` in `ExtractedWorkloadSchema` now rejects cleanly.

## 5. Example Inputs

- **Successful Input:** `"We run a customer support chatbot using GPT-4o handling around 120,000 conversations per month with a long shared system prompt. We also run a nightly batch job on Claude Sonnet 5.5 that classifies 450,000 support tickets."` -> Extracts 2 workloads, sets `batchEligiblePct: 100` on the nightly job, flags `avgInputTokens` and `avgOutputTokens` in `inferredFields`, and prompts user review.
- **Problematic Input:** `"We spend a lot on AI."` -> Rejected by minimum length or returns `confidence: "low"` with nearly all fields flagged in `inferredFields` and `missingInformation`, prompting the user to supply concrete numbers manually.
