import { connectDB, disconnectDB } from '../config/db.js';
import { createRedisClient } from '../config/redis.js';
import { Enquiry } from '../models/Enquiry.js';
import { logger } from './logger.js';

async function runPhase2Test() {
  const redis = createRedisClient('phase2-test');

  try {
    // 1. Test Redis
    const pong = await redis.ping();
    logger.info(`Redis PING response: ${pong}`);
    await redis.set('phase2:health', 'ok', 'EX', 30);
    const val = await redis.get('phase2:health');
    logger.info(`Redis read/write check: ${val}`);

    // 2. Test MongoDB Atlas & Enquiry Model
    await connectDB();

    const testId = `ENQ-TEST-${Date.now()}`;
    const created = await Enquiry.create({
      enquiryId: testId,
      telegramChatId: '123456789',
      requirements: {
        category: 'necklace',
        purity: '22K',
        budget: 150000,
      },
      status: 'NEW',
    });
    logger.info(`MongoDB Enquiry created: ${created.enquiryId} (status: ${created.status})`);

    const found = await Enquiry.findOne({ enquiryId: testId }).lean();
    logger.info(`MongoDB Enquiry verified in DB: ${found.requirements.category} - ${found.requirements.purity}`);

    // Clean up test record
    await Enquiry.deleteOne({ enquiryId: testId });
    logger.info('Cleaned up test Enquiry document');
  } finally {
    await redis.quit();
    await disconnectDB();
  }
}

runPhase2Test().catch((err) => {
  logger.error('Phase 2 verification failed', err.message);
  process.exit(1);
});
