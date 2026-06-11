// test/schemas.test.ts
import { describe, expect, it } from 'vitest';
import {
  AnalysisResult,
  DEFAULT_MAX_TRANSCRIPT_CHARS,
  MIN_TRANSCRIPT_CHARS,
  makeAnalyzeRequest,
} from '../src/schemas.js';

const AnalyzeRequest = makeAnalyzeRequest(DEFAULT_MAX_TRANSCRIPT_CHARS);

describe('AnalyzeRequest', () => {
  it('accepts a valid transcript', () => {
    const parsed = AnalyzeRequest.parse({ transcript: 'Alice: we ship Friday.' });
    expect(parsed.transcript).toBe('Alice: we ship Friday.');
  });

  it('trims surrounding whitespace and ignores unknown fields', () => {
    const parsed = AnalyzeRequest.parse({ transcript: '  hello world from the meeting  ', extra: 'ignored' });
    expect(parsed).toEqual({ transcript: 'hello world from the meeting' });
  });

  it('rejects a missing transcript', () => {
    expect(AnalyzeRequest.safeParse({}).success).toBe(false);
  });

  it('rejects an empty or whitespace-only transcript', () => {
    expect(AnalyzeRequest.safeParse({ transcript: '' }).success).toBe(false);
    expect(AnalyzeRequest.safeParse({ transcript: '   \n ' }).success).toBe(false);
  });

  it('rejects a transcript over the size limit', () => {
    const transcript = 'a'.repeat(DEFAULT_MAX_TRANSCRIPT_CHARS + 1);
    expect(AnalyzeRequest.safeParse({ transcript }).success).toBe(false);
  });

  it('respects a custom maximum length', () => {
    const small = makeAnalyzeRequest(100);
    expect(small.safeParse({ transcript: 'a'.repeat(100) }).success).toBe(true);
    expect(small.safeParse({ transcript: 'a'.repeat(101) }).success).toBe(false);
  });

  it('rejects a transcript shorter than the minimum length', () => {
    expect(AnalyzeRequest.safeParse({ transcript: 'a'.repeat(MIN_TRANSCRIPT_CHARS - 1) }).success).toBe(false);
    expect(AnalyzeRequest.safeParse({ transcript: 'a'.repeat(MIN_TRANSCRIPT_CHARS) }).success).toBe(true);
  });

  it('rejects a non-string transcript', () => {
    expect(AnalyzeRequest.safeParse({ transcript: 42 }).success).toBe(false);
  });
});

describe('AnalysisResult', () => {
  const valid = { summary: 'Short summary.', actions: ['Do X'], risks: ['Risk Y'] };

  it('accepts a valid result', () => {
    expect(AnalysisResult.safeParse(valid).success).toBe(true);
  });

  it('accepts empty actions and risks (a quiet meeting is valid)', () => {
    expect(AnalysisResult.safeParse({ summary: 'S', actions: [], risks: [] }).success).toBe(true);
  });

  it('rejects a missing key', () => {
    expect(AnalysisResult.safeParse({ summary: 'S', actions: [] }).success).toBe(false);
  });

  it('rejects oversized arrays', () => {
    expect(AnalysisResult.safeParse({ ...valid, actions: Array(51).fill('x') }).success).toBe(false);
  });

  it('rejects empty-string items', () => {
    expect(AnalysisResult.safeParse({ ...valid, risks: [''] }).success).toBe(false);
  });

  it('rejects unknown extra keys', () => {
    expect(AnalysisResult.safeParse({ ...valid, extra: 'nope' }).success).toBe(false);
  });
});
