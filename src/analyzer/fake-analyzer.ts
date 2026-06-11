// src/analyzer/fake-analyzer.ts
import { TimeoutError } from '../errors.js';
import type { Analyzer, AnalysisResult } from './types.js';

export interface FakeAnalyzerOptions {
  // Throw this instead of returning a result.
  error?: Error;
  // Never resolve; reject with TimeoutError when the signal aborts,
  // mirroring how the real adapter maps aborts.
  hang?: boolean;
}

// Deterministic offline stand-in for the LLM. Default analyzer when no
// OPENAI_API_KEY is set; configurable failure modes for tests.
export class FakeAnalyzer implements Analyzer {
  constructor(private readonly opts: FakeAnalyzerOptions = {}) {}

  async analyze(transcript: string, signal: AbortSignal): Promise<AnalysisResult> {
    if (this.opts.hang) {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new TimeoutError('analysis timed out')), {
          once: true,
        });
      });
    }
    if (this.opts.error) throw this.opts.error;
    const words = transcript.trim().split(/\s+/).length;
    return {
      summary: `Deterministic fake summary of a ${words}-word transcript.`,
      actions: ['Set OPENAI_API_KEY to get real analysis'],
      risks: ['This result was produced by the offline fake analyzer'],
    };
  }
}
