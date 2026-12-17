import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { getRedisConnectionOptions } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

export const FOLLOWUP_QUEUE_NAME = 'jewellery-quotation-followup';

let connection = null;
let followUpQueue = null;

export function createBullRedisConnection() {
  return new IORedis(getRedisConnectionOptions());
}

export function getFollowUpQueue() {
  if (!followUpQueue) {
    connection = createBullRedisConnection();
    followUpQueue = new Queue(FOLLOWUP_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    });
  }
  return followUpQueue;
}

/**
 * Schedules a delayed follow-up job (default: env.FOLLOWUP_DELAY_MS = 24 hours).
 * Uses deterministic jobId = `followup-${enquiryId}` to prevent duplicates.
 */
export async function scheduleFollowUpJob(
  { enquiryId, telegramChatId, productId },
  delayMs = env.FOLLOWUP_DELAY_MS
) {
  emitFlowEvent({
    step: 'bullmq_schedule',
    from: 'agent_sales',
    to: 'bullmq',
    status: 'completed',
    enquiryId,
    label: `Scheduled 24h follow-up (${productId})`,
  });
  const queue = getFollowUpQueue();
  const jobId = `followup-${enquiryId}`;

  // Remove any stale job with the same ID before scheduling fresh
  const existing = await queue.getJob(jobId);
  if (existing) {
    await existing.remove();
  }

  const job = await queue.add(
    'send-24h-followup',
    {
      enquiryId,
      telegramChatId: String(telegramChatId),
      productId,
      scheduledAt: new Date().toISOString(),
    },
    {
      jobId,
      delay: delayMs,
    }
  );

  logger.info(
    `Scheduled BullMQ follow-up job ${job.id} for ${enquiryId} (delay: ${Math.round(delayMs / 1000)}s)`
  );
  return job.id;
}

/**
 * Cancels a pending follow-up job if the customer responds before the timer fires.
 */
export async function cancelFollowUpJob(enquiryId) {
  const queue = getFollowUpQueue();
  const jobId = `followup-${enquiryId}`;

  const job = await queue.getJob(jobId);
  if (!job) {
    return false;
  }

  const state = await job.getState();
  if (state === 'delayed' || state === 'waiting') {
    await job.remove();
    logger.info(`Cancelled pending BullMQ follow-up job ${jobId}`);
    return true;
  }

  return false;
}

export async function closeFollowUpQueue() {
  if (followUpQueue) {
    await followUpQueue.close();
    followUpQueue = null;
  }
  if (connection) {
    await connection.quit();
    connection = null;
  }
}