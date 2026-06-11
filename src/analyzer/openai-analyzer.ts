// src/analyzer/openai-analyzer.ts
import type OpenAI from 'openai';
import { TimeoutError, UpstreamError } from '../errors.js';
import { AnalysisResult } from '../schemas.js';
import { SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import type { Analyzer } from './types.js';

// The minimal slice of the OpenAI SDK we use. Lets tests inject a mock and
// keeps the adapter honest about what it depends on. response_format reuses
// the SDK's own type so a real OpenAI instance satisfies this interface.
export interface ChatClient {
  chat: {
    completions: {
      create(
        body: {
          model: string;
          messages: { role: 'system' | 'user'; content: string }[];
          max_completion_tokens: number;
          response_format: OpenAI.Chat.Completions.ChatCompletionCreateParams['response_format'];
        },
        options: { signal: AbortSignal },
      ): Promise<{ choices: { message: { content: string | null }; finish_reason: string }[] }>;
    };
  };
}

// Hand-written JSON schema for OpenAI structured outputs. Kept loose on
// purpose: the strict, bounded check is the local Zod validation below.
const RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'analysis',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        actions: { type: 'array', items: { type: 'string' } },
        risks: { type: 'array', items: { type: 'string' } },
      },
      required: ['summary', 'actions', 'risks'],
      additionalProperties: false,
    },
  },
} as const;

// Generous circuit breaker for cost, not a conciseness tool: on reasoning
// models the cap also covers reasoning tokens, so it must leave headroom.
export const MAX_COMPLETION_TOKENS = 4096;

export class OpenAiAnalyzer implements Analyzer {
  constructor(
    private readonly client: ChatClient,
    private readonly model: string,
  ) {}

  async analyze(transcript: string, signal: AbortSignal): Promise<AnalysisResult> {
    // One retry on invalid output; a second sample usually fixes transient
    // formatting failures.
    for (let attempt = 0; attempt < 2; attempt++) {
      const { content, finishReason } = await this.complete(transcript, signal);
      if (finishReason === 'length') {
        // An identical retry would hit the same cap; fail fast instead of paying twice.
        throw new UpstreamError('model response was truncated by the completion budget');
      }
      const parsed = AnalysisResult.safeParse(tryJsonParse(content));
      if (parsed.success) return parsed.data;
    }
    // Never include model output in the error: it is untrusted.
    throw new UpstreamError('model returned an invalid response');
  }

  private async complete(
    transcript: string,
    signal: AbortSignal,
  ): Promise<{ content: string; finishReason: string }> {
    let response;
    try {
      response = await this.client.chat.completions.create(
        {
          model: this.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: buildUserMessage(transcript) },
          ],
          max_completion_tokens: MAX_COMPLETION_TOKENS,
          response_format: RESPONSE_FORMAT,
        },
        { signal },
      );
    } catch (err) {
      if (signal.aborted) throw new TimeoutError('analysis timed out');
      throw new UpstreamError('model call failed', { cause: err });
    }
    const choice = response.choices[0];
    return { content: choice?.message.content ?? '', finishReason: choice?.finish_reason ?? 'stop' };
  }
}

function tryJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
