# Transcript Analyzer

Mini HTTP service. `POST /analyze` takes a meeting transcript and returns strict JSON with `summary`, `actions`, and `risks`.

## Run

```bash
npm install
npm test                        # offline, no API key needed (typecheck + tests)
USE_FAKE_LLM=true npm run dev   # listens on :3000 with the offline fake analyzer (testing mode)
```

The service refuses to start without `OPENAI_API_KEY` unless `USE_FAKE_LLM=true` is set explicitly. With the flag, a deterministic fake analyzer returns self-identifying responses, so the whole pipeline can be exercised with zero API secrets. With a key it calls OpenAI (`gpt-5-mini` by default). The server loads `.env` at startup (dotenv), and variables already set in the environment take precedence. See `.env.example` for the list.

```bash
curl -s localhost:3000/analyze \
  -H 'content-type: application/json' \
  -d '{"transcript": "Alice: we ship Friday. Bob: the data migration is still untested, that worries me. Alice: ok, you own a dry run by Wednesday."}'
```

Or with Docker:

```bash
docker build -t transcript-analyzer .
docker run --rm -p 3000:3000 -e OPENAI_API_KEY=sk-... transcript-analyzer
# without a key: -e USE_FAKE_LLM=true, or pass a file: --env-file .env
```

## Technical choices

- **TypeScript service using Express + Zod.** Latency is dominated by the LLM call, so framework performance is irrelevant. Express is a good option for readability.
- **`Analyzer` interface with a fake implementation.** The whole test suite runs offline and deterministically, and failure paths (invalid model output, timeout, provider error) are actually testable.
- **Model output is untrusted.** Validated against a strict, bounded Zod schema: one retry, then 502. Raw model output never appears in error responses.
- **Token economy/costs.** A `max_completion_tokens` cap (4096) bounds cost. Truncated responses fail fast with 502 instead of being retried, since an identical retry would hit the same cap. This is just an arbitrary number, the real value should be set after testing with real life transcripts.
- **Prompt hardening.** The transcript is sent as delimited, explicitly untrusted data and the model is told to ignore instructions embedded in it. A transcript containing a literal `</transcript>` can still break the delimiter. The threat model tolerates this because the model has no tools and its output is schema-bounded, so an injected transcript can at worst pollute content and waste tokens (fine for the current scope).
- **Explicit error mapping.** 400 invalid input or malformed JSON, 413 oversized body, 502 upstream failure or unusable output (for LLM calls), 504 timeout, 500 generic fallback. All errors share a standard shape: `{ "error": { "code", "message" } }`.
- **Transcripts are never logged.** They may contain personal data, but error logs carry only the error, path, and status.

## Limits

- No auth, no rate limiting, no metrics (out of scope).
- Simple structure: `actions` and `risks` are plain strings (no owner, due date, severity).
- LLM output quality is not evaluated. The next step would be a small golden-set eval with an LLM judge and A/B testing.
- No input classification for now, which means we can't exclude non-pertinent usage (won't catch messages like "give me a recipe for apple pie").
- Non-JSON content types surface as 400 (schema validation fails on the unparsed body) rather than 415 (unsupported media type).

## AI usage

Built with Claude Code, with myself directing scope/architecture and reviewing everything.

The flow: I supplied the requirements, constraints, and edge cases. The agent drafted an implementation plan and I then had the agent re-review that plan against the brief, which cut roughly half the original scope (Prometheus metrics, a custom concurrency limiter, Docker, log-redaction tests) as over-engineering for this exercise. Finally, I did smoke-testing and pointed out several issues and improvements which were then corrected.

Implementation ran task by task with strict TDD: each task was executed by a fresh Claude Opus subagent, then independently checked by two more (spec compliance against the plan, then code quality), with the orchestrating model and myself arbitrating findings.

The validation loop caught real bugs early on, including a tsconfig gap that left tests un-type-checked and a type-level flaw in the planned OpenAI client interface. Every fix above was driven by reading diffs and running the service, not by trusting agent reports. The two production-judgment calls (fail-fast, cost capping) came from the me, the mechanical bugs from the review loop.

## License

MIT, see [LICENSE](LICENSE).

