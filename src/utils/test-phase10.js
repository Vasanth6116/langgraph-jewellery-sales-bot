import {
    scheduleFollowUpJob,
    cancelFollowUpJob,
    closeFollowUpQueue,
  } from '../jobs/followup.queue.js';
  import { startFollowUpWorker, stopFollowUpWorker } from '../jobs/followup.worker.js';
  import { logger } from './logger.js';
  
  async function runPhase10Test() {
    const firedEnquiries = [];
  
    startFollowUpWorker(async (data) => {
      logger.info('Follow-up callback triggered with payload:', data);
      firedEnquiries.push(data.enquiryId);
    });
  
    // Job 1: Scheduled with 3-second delay -> SHOULD fire
    await scheduleFollowUpJob(
      {
        enquiryId: 'ENQ-TEST-FIRE',
        telegramChatId: '6344242913',
        productId: 'PRD-001',
      },
      3000
    );
  
    // Job 2: Scheduled with 10-second delay, then immediately cancelled -> should NOT fire
    await scheduleFollowUpJob(
      {
        enquiryId: 'ENQ-TEST-CANCEL',
        telegramChatId: '6344242913',
        productId: 'PRD-010',
      },
      10000
    );
    const cancelled = await cancelFollowUpJob('ENQ-TEST-CANCEL');
    logger.info(`Cancelled ENQ-TEST-CANCEL: ${cancelled}`);
  
    // Wait 4.5 seconds so Job 1 fires cleanly
    await new Promise((resolve) => setTimeout(resolve, 4500));
  
    logger.info('Fired enquiries list:', firedEnquiries);
  
    await stopFollowUpWorker();
    await closeFollowUpQueue();
  }
  
  runPhase10Test().catch((err) => {
    logger.error('Phase 10 test failed', err.message);
    process.exit(1);
  });