// src/index.ts
import 'dotenv/config';
import OpenAI from 'openai';
import pino from 'pino';
import { FakeAnalyzer } from './analyzer/fake-analyzer.js';
import { OpenAiAnalyzer } from './analyzer/openai-analyzer.js';
import { loadConfig } from './config.js';
import { createApp } from './server.js';

const config = loadConfig();
const logger = pino({ level: 'info' });

const analyzer =
  config.useFakeLlm || !config.openaiApiKey
    ? new FakeAnalyzer()
    : new OpenAiAnalyzer(new OpenAI({ apiKey: config.openaiApiKey }), config.openaiModel);

if (config.useFakeLlm) {
  logger.warn('USE_FAKE_LLM=true: serving deterministic fake analyses');
}

const app = createApp({ analyzer, llmTimeoutMs: config.llmTimeoutMs, logger });
app.listen(config.port, () => {
  logger.info({ port: config.port }, 'transcript-analyzer listening');
});
