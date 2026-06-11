import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FakeAnalyzer } from '../src/analyzer/fake-analyzer.js';
import { UpstreamError } from '../src/errors.js';
import { AnalysisResult } from '../src/schemas.js';
import { createApp } from '../src/server.js';

const logger = pino({ level: 'silent' });

function appWith(analyzer = new FakeAnalyzer(), llmTimeoutMs = 1000, maxTranscriptChars = 50_000) {
  return createApp({ analyzer, llmTimeoutMs, maxTranscriptChars, logger });
}

describe('POST /analyze', () => {
  it('returns 200 with a strict AnalysisResult for a valid transcript', async () => {
    const res = await request(appWith())
      .post('/analyze')
      .send({ transcript: 'Alice: we ship Friday. Bob: the migration is risky.' });
    expect(res.status).toBe(200);
    expect(() => AnalysisResult.parse(res.body)).not.toThrow();
  });

  it('returns 400 with a safe body when transcript is missing', async () => {
    const res = await request(appWith()).post('/analyze').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('returns 400 when transcript is empty or whitespace', async () => {
    const res = await request(appWith()).post('/analyze').send({ transcript: '   ' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when transcript exceeds the configured max length', async () => {
    const res = await request(appWith(new FakeAnalyzer(), 1000, 100))
      .post('/analyze')
      .send({ transcript: 'a'.repeat(101) });
    expect(res.status).toBe(400);
  });

  it('returns 400 on malformed JSON', async () => {
    const res = await request(appWith())
      .post('/analyze')
      .set('content-type', 'application/json')
      .send('{not json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('returns 413 when the body exceeds the size limit', async () => {
    const res = await request(appWith())
      .post('/analyze')
      .send({ transcript: 'a'.repeat(2_000_000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('payload_too_large');
  });

  it('returns 502 when the analyzer reports an upstream failure', async () => {
    const analyzer = new FakeAnalyzer({ error: new UpstreamError('model returned an invalid response') });
    const res = await request(appWith(analyzer)).post('/analyze').send({ transcript: 'a perfectly valid meeting transcript' });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('upstream_error');
  });

  it('returns 504 when the analyzer exceeds the timeout', async () => {
    const res = await request(appWith(new FakeAnalyzer({ hang: true }), 20))
      .post('/analyze')
      .send({ transcript: 'a perfectly valid meeting transcript' });
    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe('upstream_timeout');
  });

  it('returns a generic 500 that does not leak internal messages', async () => {
    const analyzer = new FakeAnalyzer({ error: new Error('secret internal detail') });
    const res = await request(appWith(analyzer)).post('/analyze').send({ transcript: 'a perfectly valid meeting transcript' });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });
});

describe('GET /health', () => {
  it('returns ok', async () => {
    const res = await request(appWith()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
