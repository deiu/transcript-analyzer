// src/schemas.ts
import { z } from 'zod';

export const MIN_TRANSCRIPT_CHARS = 20;
export const MAX_TRANSCRIPT_CHARS = 50_000;

// Input: minimal validation. Unknown extra fields are ignored (Postel), the
// transcript itself must be a bounded string: the floor filters degenerate
// inputs before they cost an LLM call, the ceiling bounds that call's cost.
export const AnalyzeRequest = z.object({
  transcript: z
    .string()
    .trim()
    .min(MIN_TRANSCRIPT_CHARS, `must be at least ${MIN_TRANSCRIPT_CHARS} characters`)
    .max(MAX_TRANSCRIPT_CHARS, `must be at most ${MAX_TRANSCRIPT_CHARS} characters`),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequest>;

// Output: strict and bounded, because model output is untrusted.
export const AnalysisResult = z
  .object({
    summary: z.string().min(1).max(2000),
    actions: z.array(z.string().min(1).max(500)).max(50),
    risks: z.array(z.string().min(1).max(500)).max(50),
  })
  .strict();

export type AnalysisResult = z.infer<typeof AnalysisResult>;
