// src/index.ts
import 'dotenv/config';
import OpenAI from 'openai';
import pino from 'pino';
import { FakeAnalyzer } from './analyzer/fake-analyzer.js';
import { OpenAiAnalyzer } from './analyzer/openai-analyzer.js';
import { loadConfig, type Config } from './config.js';
import { createApp } from './server.js';

const logger = pino({ level: 'info' });

let config: Config;
try {
  config = loadConfig();
} catch (err) {
  logger.fatal(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

const analyzer =
  config.useFakeLlm || !config.openaiApiKey
    ? new FakeAnalyzer()
    : new OpenAiAnalyzer(new OpenAI({ apiKey: config.openaiApiKey }), config.openaiModel);

if (config.useFakeLlm) {
  logger.warn('USE_FAKE_LLM=true: serving deterministic fake analyses');
}

const app = createApp({
  analyzer,
  llmTimeoutMs: config.llmTimeoutMs,
  maxTranscriptChars: config.maxTranscriptChars,
  logger,
});
const server = app.listen(config.port, () => {
  logger.info({ port: config.port }, 'transcript-analyzer listening');
});

// Close the listener on termination so ports and processes don't linger;
// force-exit if in-flight connections refuse to drain.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    logger.info({ signal }, 'shutting down');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
