import { env } from '../config/env.js';

const secretsToMask = [
  env.TELEGRAM_BOT_TOKEN,
  env.GEMINI_API_KEY,
  env.MONGODB_URI,
  env.REDIS_PASSWORD,
].filter((secret) => Boolean(secret) && secret.length > 6);

function redact(input) {
  let text = typeof input === 'string' ? input : JSON.stringify(input, null, 2);
  if (!text) return '';

  for (const secret of secretsToMask) {
    text = text.split(secret).join('***REDACTED***');
  }
  return text;
}

function formatMessage(level, message, meta) {
  const timestamp = new Date().toISOString();
  const safeMessage = redact(message);
  const safeMeta = meta !== undefined ? ` | ${redact(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${safeMessage}${safeMeta}`;
}

export const logger = {
  info(message, meta) {
    console.log(formatMessage('info', message, meta));
  },
  warn(message, meta) {
    console.warn(formatMessage('warn', message, meta));
  },
  error(message, meta) {
    console.error(formatMessage('error', message, meta));
  },
  debug(message, meta) {
    if (env.NODE_ENV === 'development') {
      console.debug(formatMessage('debug', message, meta));
    }
  },
};