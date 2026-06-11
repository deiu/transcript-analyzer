// src/analyzer/types.ts
import type { AnalysisResult } from '../schemas.js';

export type { AnalysisResult };

export interface Analyzer {
  // Resolves with a validated AnalysisResult or rejects with an AppError
  // (UpstreamError / TimeoutError). Implementations own output validation.
  analyze(transcript: string, signal: AbortSignal): Promise<AnalysisResult>;
}
