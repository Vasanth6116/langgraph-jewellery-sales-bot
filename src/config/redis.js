import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export function getRedisConnectionOptions() {
  const options = {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    maxRetriesPerRequest: null, // Required by BullMQ for blocking commands
    enableReadyCheck: false,
  };

  if (env.REDIS_PASSWORD) {
    options.password = env.REDIS_PASSWORD;
  }

  if (env.REDIS_TLS) {
    options.tls = {};
  }

  return options;
}

export function createRedisClient(clientName = 'default') {
  const client = new Redis(getRedisConnectionOptions());

  client.on('connect', () => {
    logger.info(`Redis client [${clientName}] connected`);
  });

  client.on('error', (err) => {
    logger.error(`Redis client [${clientName}] error`, err.message);
  });

  return client;
}