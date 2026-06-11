// src/schemas.ts
import { z } from 'zod';

export const MIN_TRANSCRIPT_CHARS = 20;
export const DEFAULT_MAX_TRANSCRIPT_CHARS = 50_000;

// Input: minimal validation. Unknown extra fields are ignored (Jon Postel mantra).
// Transcript itself must be a bounded string: the floor filters low quality
// inputs before they cost an LLM call, and the ceiling bounds that call's cost.
// The ceiling is deployment-specific (MAX_TRANSCRIPT_CHARS env), so the schema
// is built from config at startup.
export function makeAnalyzeRequest(maxTranscriptChars: number) {
  return z.object({
    transcript: z
      .string()
      .trim()
      .min(MIN_TRANSCRIPT_CHARS, `must be at least ${MIN_TRANSCRIPT_CHARS} characters`)
      .max(maxTranscriptChars, `must be at most ${maxTranscriptChars} characters`),
  });
}

export type AnalyzeRequest = z.infer<ReturnType<typeof makeAnalyzeRequest>>;

// Output: strict and bounded, because model output is untrusted.
export const AnalysisResult = z
  .object({
    summary: z.string().min(1).max(2000),
    actions: z.array(z.string().min(1).max(500)).max(50),
    risks: z.array(z.string().min(1).max(500)).max(50),
  })
  .strict();

export type AnalysisResult = z.infer<typeof AnalysisResult>;
