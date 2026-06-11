import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('throws when OPENAI_API_KEY is missing and the fake is not requested', () => {
    expect(() => loadConfig({})).toThrow(/USE_FAKE_LLM/);
  });

  it('selects the fake analyzer when USE_FAKE_LLM=true and no key is set', () => {
    const config = loadConfig({ USE_FAKE_LLM: 'true' });
    expect(config.useFakeLlm).toBe(true);
    expect(config.openaiApiKey).toBeUndefined();
  });

  it('prefers the fake when USE_FAKE_LLM=true even with a key present', () => {
    const config = loadConfig({ USE_FAKE_LLM: 'true', OPENAI_API_KEY: 'sk-test' });
    expect(config.useFakeLlm).toBe(true);
  });

  it('uses the real provider with documented defaults when a key is set', () => {
    const config = loadConfig({ OPENAI_API_KEY: 'sk-test' });
    expect(config).toEqual({
      port: 3000,
      openaiApiKey: 'sk-test',
      openaiModel: 'gpt-5-mini',
      llmTimeoutMs: 20_000,
      maxTranscriptChars: 50_000,
      useFakeLlm: false,
    });
  });

  it('allows overriding the transcript ceiling, but not below the floor', () => {
    expect(loadConfig({ USE_FAKE_LLM: 'true', MAX_TRANSCRIPT_CHARS: '1000' }).maxTranscriptChars).toBe(1000);
    expect(() => loadConfig({ USE_FAKE_LLM: 'true', MAX_TRANSCRIPT_CHARS: '5' })).toThrow();
  });

  it('rejects values other than true/false for USE_FAKE_LLM', () => {
    expect(() => loadConfig({ OPENAI_API_KEY: 'sk-test', USE_FAKE_LLM: '1' })).toThrow();
  });
});
