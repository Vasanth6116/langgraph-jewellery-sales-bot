import { Worker } from 'bullmq';
import { FOLLOWUP_QUEUE_NAME, createBullRedisConnection } from './followup.queue.js';
import { logger } from '../utils/logger.js';

let workerInstance = null;
let workerConnection = null;

/**
 * Starts the BullMQ worker listening on `jewellery-quotation-followup`.
 * `onFollowUpDue(jobData)` is called whenever a delayed job becomes due.
 */
export function startFollowUpWorker(onFollowUpDue) {
  if (workerInstance) {
    return workerInstance;
  }

  workerConnection = createBullRedisConnection();

  workerInstance = new Worker(
    FOLLOWUP_QUEUE_NAME,
    async (job) => {
      logger.info(`[Worker] Processing follow-up job ${job.id} for ${job.data.enquiryId}`);
      await onFollowUpDue(job.data);
    },
    {
      connection: workerConnection,
      concurrency: 5,
    }
  );

  workerInstance.on('completed', (job) => {
    logger.info(`[Worker] Completed job ${job.id}`);
  });

  workerInstance.on('failed', (job, err) => {
    logger.error(`[Worker] Job ${job?.id} failed`, err.message);
  });

  logger.info(`BullMQ Follow-Up Worker started on queue "${FOLLOWUP_QUEUE_NAME}"`);
  return workerInstance;
}

export async function stopFollowUpWorker() {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
  if (workerConnection) {
    await workerConnection.quit();
    workerConnection = null;
  }
  logger.info('BullMQ Follow-Up Worker stopped');
}