// src/server.ts
import express from 'express';
import type { ErrorRequestHandler, Express } from 'express';
import type { Logger } from 'pino';
import type { Analyzer } from './analyzer/types.js';
import { PayloadTooLargeError, ValidationError, toSafeBody } from './errors.js';
import { makeAnalyzeRequest } from './schemas.js';

export interface AppDeps {
  analyzer: Analyzer;
  llmTimeoutMs: number;
  maxTranscriptChars: number;
  logger: Logger;
}

export function createApp({ analyzer, llmTimeoutMs, maxTranscriptChars, logger }: AppDeps): Express {
  const analyzeRequest = makeAnalyzeRequest(maxTranscriptChars);
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/analyze', async (req, res, next) => {
    const parsed = analyzeRequest.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      next(new ValidationError(`transcript: ${issue?.message ?? 'invalid request'}`));
      return;
    }
    try {
      const result = await analyzer.analyze(parsed.data.transcript, AbortSignal.timeout(llmTimeoutMs));
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    const { status, body } = toSafeBody(mapBodyParserError(err));
    if (status >= 500) {
      // Log the failure, never the request body: transcripts may contain
      // personal data.
      logger.error({ err, path: req.path, status }, 'request failed');
    }
    res.status(status).json(body);
  };
  app.use(errorHandler);

  return app;
}

// Body-parser failures arrive as generic errors tagged with a `type`;
// translate them into our taxonomy so the response shape stays uniform.
function mapBodyParserError(err: unknown): unknown {
  if (err && typeof err === 'object' && 'type' in err) {
    if (err.type === 'entity.too.large') return new PayloadTooLargeError('request body exceeds 1mb');
    if (err.type === 'entity.parse.failed') return new ValidationError('malformed JSON body');
  }
  return err;
}
