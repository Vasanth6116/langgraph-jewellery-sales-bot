import { generatePlainText } from '../services/gemini.service.js';
import { cancelFollowUpJob } from '../jobs/followup.queue.js';
import { logger } from '../utils/logger.js';

const FOLLOWUP_SYSTEM_INSTRUCTION = `
You are the Customer Relationship Specialist at Aura Heritage Jewellers.
Write a warm, polite, concise (2-3 sentences) 24-hour follow-up message on Telegram for a customer who received a jewellery quotation yesterday and hasn't replied yet.

Rules:
- Mention the specific jewellery design name and enquiry reference naturally.
- Gently remind them that the illustrative estimate was valid for 24 hours and offer help with questions, customization, or booking a store callback.
- Keep it warm, respectful, and pressure-free. Do NOT invent new prices or discounts.
`.trim();

/**
 * Handles explicit post-quotation customer actions (button clicks):
 * 'CONVERTED' | 'CALLBACK_REQUESTED' | 'NOT_INTERESTED'
 */
export async function handlePostQuoteCustomerAction({ enquiryId, actionStatus, product }) {
  logger.info(`Agent 4 (Relationship) processing status update for ${enquiryId} -> ${actionStatus}`);

  // Cancel any pending 24h follow-up timer in Redis
  await cancelFollowUpJob(enquiryId);

  const productName = product?.name || 'your selected design';

  switch (actionStatus) {
    case 'CONVERTED':
      return {
        nextStatus: 'CONVERTED',
        replyText:
          `🎉 *Thank you for confirming your interest!* (\`${enquiryId}\`)\n\n` +
          `We have reserved your enquiry for *${productName}*.\n` +
          `Our senior jewellery consultant will reach out shortly to assist you with exact weight confirmation, sizing, and billing.\n\n` +
          `_Need to explore another piece? Send /start anytime._`,
      };

    case 'CALLBACK_REQUESTED':
      return {
        nextStatus: 'CALLBACK_REQUESTED',
        replyText:
          `📞 *Store Callback Scheduled* (\`${enquiryId}\`)\n\n` +
          `We've noted your callback request regarding *${productName}*.\n` +
          `An Aura Heritage Jewellers specialist will connect with you shortly to answer any questions about purity, craftsmanship, or customization.\n\n` +
          `_Need to start a new enquiry? Send /start anytime._`,
      };

    case 'NOT_INTERESTED':
    default:
      return {
        nextStatus: 'NOT_INTERESTED',
        replyText:
          `Thank you for letting us know (\`${enquiryId}\`).\n\n` +
          `We've closed this quotation for *${productName}* with no further follow-ups.\n` +
          `Whenever you'd like to explore other designs or budgets, simply type /start!`,
      };
  }
}

/**
 * Generates a personalized 24-hour follow-up reminder message via Gemini
 * with a clean deterministic fallback if the API is temporarily busy.
 */
export async function generateFollowUpReminderText(enquiry) {
  const productName = enquiry.selectedProduct?.name || 'your selected jewellery piece';
  const productId = enquiry.selectedProduct?.productId || '';
  const estimatedTotal = enquiry.pricingDetails?.estimatedTotal
    ? `₹${Number(enquiry.pricingDetails.estimatedTotal).toLocaleString('en-IN')}`
    : null;

  try {
    const prompt = `
Enquiry Reference: ${enquiry.enquiryId}
Selected Product: ${productName} (${productId})
Illustrative Estimate: ${estimatedTotal || 'Sent in quotation PDF'}
Customer Occasion/Notes: ${enquiry.requirements?.occasion || 'General'}
`.trim();

    const message = await generatePlainText({
      systemInstruction: FOLLOWUP_SYSTEM_INSTRUCTION,
      prompt,
      temperature: 0.4,
    });

    return `✨ *Gentle Reminder — Aura Heritage Jewellers* (\`${enquiry.enquiryId}\`)\n\n${message}`;
  } catch (error) {
    logger.warn('Gemini follow-up generation failed, using clean fallback template', error.message);
    return (
      `✨ *Gentle Reminder — Aura Heritage Jewellers* (\`${enquiry.enquiryId}\`)\n\n` +
      `We wanted to check in regarding your quotation for *${productName}*` +
      `${estimatedTotal ? ` (Illustrative Estimate: ${estimatedTotal})` : ''}.\n` +
      `Please let us know if you would like to proceed, request a callback, or explore other options!`
    );
  }
}