import { connectDB, disconnectDB } from '../config/db.js';
import { Enquiry } from '../models/Enquiry.js';
import { logger } from './logger.js';

async function inspectRecentEnquiries() {
  await connectDB();

  const recent = await Enquiry.find({})
    .sort({ updatedAt: -1 })
    .limit(5)
    .lean();

  logger.info(`Showing ${recent.length} most recent enquiries in MongoDB Atlas:`);

  for (const enq of recent) {
    console.log({
      enquiryId: enq.enquiryId,
      status: enq.status,
      requirements: enq.requirements,
      selectedProduct: enq.selectedProduct?.productId || null,
      estimatedTotalInr: enq.pricingDetails?.estimatedTotal || null,
      followUpScheduled: enq.followUpScheduled,
      followUpSentAt: enq.followUpSentAt,
      turnsCount: enq.conversationHistory?.length || 0,
      updatedAt: enq.updatedAt,
    });
  }

  await disconnectDB();
}

inspectRecentEnquiries().catch((err) => {
  logger.error('Inspection failed', err.message);
  process.exit(1);
});