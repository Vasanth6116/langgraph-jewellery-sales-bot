import { connectDB, disconnectDB } from './config/db.js';
import { createExpressApp, startHttpServer } from './server.js';
import {
  initTelegramBot,
  startTelegramPolling,
  stopTelegramBot,
} from './telegram/bot.js';
import { registerTelegramHandlers } from './telegram/handlers.js';
import { buildPostQuoteActionKeyboard } from './telegram/keyboards.js';
import { startFollowUpWorker, stopFollowUpWorker } from './jobs/followup.worker.js';
import { closeFollowUpQueue } from './jobs/followup.queue.js';
import { getEnquiryById, appendConversationTurn } from './services/enquiry.service.js';
import { generateFollowUpReminderText } from './agents/relationship.agent.js';
import { logger } from './utils/logger.js';

let httpServer = null;

async function processDueFollowUp(bot, jobData) {
  const { enquiryId, telegramChatId } = jobData;
  const enquiry = await getEnquiryById(enquiryId);

  if (!enquiry) {
    logger.warn(`[FollowUp] Enquiry ${enquiryId} not found in MongoDB. Skipping.`);
    return;
  }

  // Idempotency guard: only follow up if quotation is still awaiting customer reply
  if (enquiry.status !== 'QUOTATION_SENT') {
    logger.info(
      `[FollowUp] Skipping ${enquiryId} because current status is "${enquiry.status}"`
    );
    return;
  }

  const reminderText = await generateFollowUpReminderText(enquiry);

  await bot.api.sendMessage(telegramChatId, reminderText, {
    parse_mode: 'Markdown',
    reply_markup: buildPostQuoteActionKeyboard(enquiryId),
  });

  enquiry.status = 'FOLLOWED_UP';
  enquiry.followUpSentAt = new Date();
  enquiry.followUpScheduled = false;
  await enquiry.save();

  await appendConversationTurn(enquiryId, 'assistant', reminderText);
  logger.info(`[FollowUp] Sent automated follow-up reminder for ${enquiryId} to chat ${telegramChatId}`);
}

async function bootstrap() {
  logger.info('Starting Multi-Agent Jewellery Enquiry-to-Sale Automation System...');

  // 1. Connect to MongoDB Atlas
  await connectDB();

  // 2. Start Express Health Server
  const app = createExpressApp();
  httpServer = await startHttpServer(app);

  // 3. Initialize Telegram Bot & Register Handlers
  const bot = initTelegramBot();
  registerTelegramHandlers(bot);

  // 4. Start BullMQ Follow-Up Worker
  startFollowUpWorker(async (jobData) => {
    await processDueFollowUp(bot, jobData);
  });

  // 5. Start Telegram Long Polling
  startTelegramPolling(bot);

  logger.info('System is online and ready to receive Telegram messages!');
}

async function shutdown(signal) {
  logger.warn(`Received ${signal}. Shutting down gracefully...`);

  try {
    await stopTelegramBot();
    await stopFollowUpWorker();
    await closeFollowUpQueue();

    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
      logger.info('Express HTTP server closed');
    }

    await disconnectDB();
    logger.info('Shutdown complete. Exiting.');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown', error.message);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

bootstrap().catch((error) => {
  logger.error('Fatal startup error', error.message);
  process.exit(1);
});