// src/config.ts
import { z } from 'zod';
import { DEFAULT_MAX_TRANSCRIPT_CHARS, MIN_TRANSCRIPT_CHARS } from './schemas.js';

const Env = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-5-mini'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
  // The ceiling must stay above the validation floor or every request would fail.
  MAX_TRANSCRIPT_CHARS: z.coerce
    .number()
    .int()
    .min(MIN_TRANSCRIPT_CHARS)
    .default(DEFAULT_MAX_TRANSCRIPT_CHARS),
  USE_FAKE_LLM: z.enum(['true', 'false']).default('false'),
});

export interface Config {
  port: number;
  openaiApiKey: string | undefined;
  openaiModel: string;
  llmTimeoutMs: number;
  maxTranscriptChars: number;
  useFakeLlm: boolean;
}

// Fails fast at startup with a clear Zod message on invalid values.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = Env.parse(env);
  const openaiApiKey = parsed.OPENAI_API_KEY || undefined;
  const useFakeLlm = parsed.USE_FAKE_LLM === 'true';
  if (!openaiApiKey && !useFakeLlm) {
    // A missing key must be loud: silently serving fake analyses would mask
    // a production misconfiguration. The fake is an explicit opt-in.
    throw new Error(
      'OPENAI_API_KEY is not set. Provide a key, or set USE_FAKE_LLM=true to run the offline fake analyzer.',
    );
  }
  return {
    port: parsed.PORT,
    openaiApiKey,
    openaiModel: parsed.OPENAI_MODEL,
    llmTimeoutMs: parsed.LLM_TIMEOUT_MS,
    maxTranscriptChars: parsed.MAX_TRANSCRIPT_CHARS,
    useFakeLlm,
  };
}
