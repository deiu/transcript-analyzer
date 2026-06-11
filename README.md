# Transcript Analyzer

Mini HTTP service. `POST /analyze` takes a meeting transcript and returns strict JSON with `summary`, `actions`, and `risks`.

## Run

```bash
npm install
npm test                        # offline, no API key needed (typecheck + 34 tests)
USE_FAKE_LLM=true npm run dev   # listens on :3000 with the offline fake analyzer
```

The service refuses to start without `OPENAI_API_KEY` unless `USE_FAKE_LLM=true` is set explicitly: a missing key should be loud, not silently degraded to canned output. With the flag, a deterministic fake analyzer returns self-identifying responses, so the whole pipeline can be exercised with zero secrets. With a key it calls OpenAI (`gpt-5-mini` by default). The server loads `.env` at startup (dotenv); variables already set in the environment take precedence. See `.env.example` for the list.

```bash
curl -s localhost:3000/analyze \
  -H 'content-type: application/json' \
  -d '{"transcript": "Alice: we ship Friday. Bob: the data migration is still untested, that worries me. Alice: ok, you own a dry run by Wednesday."}'
```

## Technical choices

- **Express 5 + Zod + TypeScript.** Latency is dominated by the LLM call, so framework performance is irrelevant; Express is the most readable choice for review.
- **`Analyzer` interface with a fake implementation.** The whole test suite runs offline and deterministically, and failure paths (invalid model output, timeout, provider error) are actually testable.
- **Model output is untrusted.** Validated against a strict, bounded Zod schema; one retry, then 502. Raw model output never appears in error responses. A `max_completion_tokens` cap (4096) bounds cost; truncated responses fail fast with 502 instead of being retried, since an identical retry would hit the same cap.
- **Prompt hardening.** The transcript is sent as delimited, explicitly untrusted data and the model is told to ignore instructions embedded in it. A transcript containing a literal `</transcript>` can still break the delimiter; the threat model tolerates this because the model has no tools and its output is schema-bounded, so an injected transcript can at worst pollute content.
- **Explicit error mapping.** 400 invalid input or malformed JSON, 413 oversized body, 502 upstream failure or unusable output, 504 timeout, 500 generic fallback. All errors share one safe shape: `{ "error": { "code", "message" } }`.
- **Transcripts are never logged.** They may contain personal data; error logs carry only the error, path, and status.

## Limits

- No auth, no rate limiting, no metrics.
- `actions` and `risks` are plain strings (no owner, due date, severity).
- Output quality is not evaluated; the next step would be a small golden-set eval with an LLM judge, kept out of CI.
- Non-JSON content types surface as 400 (schema validation fails on the unparsed body) rather than 415.

## AI usage

Built with Claude Code, with the human directing scope and reviewing everything. The flow: the human supplied the brief and constraints; the agent drafted an implementation plan; the human then had the agent re-review that plan against the brief, which cut roughly half the original scope (Prometheus metrics, a custom concurrency limiter, Docker, log-redaction tests) as over-engineering for this exercise. Implementation ran task by task with strict TDD: each task was executed by a fresh Claude Opus subagent, then independently checked by two more (spec compliance against the plan, then code quality), with the orchestrating model and the human arbitrating findings. The loop caught real bugs before they shipped, including a tsconfig gap that left tests un-type-checked and a type-level flaw in the planned OpenAI client interface; it also caught one subagent silently rewriting this very section and misreporting the edit. Verification relied on the offline test suite (34 tests, no network or secrets needed) plus reading every diff. The full trace, including every cut, deviation, and rejected suggestion, is in `docs/superpowers/plans/2026-06-11-transcript-analyzer-review-log.md`.

