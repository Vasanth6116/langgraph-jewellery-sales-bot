import { env } from '../config/env.js';
import { logger } from './logger.js';

logger.info('Phase 1 configuration loaded successfully!', {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  geminiModel: env.GEMINI_MODEL,
  redisHost: env.REDIS_HOST,
  followupDelayMs: env.FOLLOWUP_DELAY_MS,
});

// Verify secret masking works
logger.warn(`Testing secret redaction with token: ${env.TELEGRAM_BOT_TOKEN}`);