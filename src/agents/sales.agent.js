import { getProductById } from '../tools/catalogue.tool.js';
import { calculateProductQuotation } from '../tools/pricing.tool.js';
import { generateQuotationPdf } from '../services/pdf.service.js';
import { logger } from '../utils/logger.js';

export async function runSalesAgent({ enquiryId, selectedProductId }) {
  logger.info(`Agent 3 (Sales) preparing quotation for ${enquiryId} | Product: ${selectedProductId}`);

  // Step 1: Verify product exists in catalogue
  const product = getProductById(selectedProductId);
  if (!product) {
    logger.warn(`Agent 3 could not find productId "${selectedProductId}"`);
    return {
      success: false,
      errorMessage: `Sorry, I couldn't find product \`${selectedProductId}\` in our catalogue. Please select one of the suggested designs above.`,
    };
  }

  // Step 2: Deterministic pricing calculation
  const pricing = calculateProductQuotation(product);

  // Step 3: Generate PDF quotation document
  const pdfPath = await generateQuotationPdf({
    enquiryId,
    product,
    pricing,
  });

  // Step 4: Build customer-facing Telegram summary message
  const summaryText =
    `📄 *Estimated Quotation Ready* (\`${enquiryId}\`)\n\n` +
    `*Design:* ${product.name} (\`${product.productId}\`)\n` +
    `*Purity & Weight:* ${pricing.purity} Gold • ${pricing.weightGrams.toFixed(2)}g\n\n` +
    `*Price Breakdown (Illustrative):*\n` +
    `• Gold Value (@ ₹${pricing.goldRatePerGram.toLocaleString('en-IN')}/g): ₹${pricing.baseGoldValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `• Making Charges (${pricing.makingChargePercent}%): ₹${pricing.makingCharges.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `• Subtotal: ₹${pricing.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `• GST (${pricing.gstPercent}%): ₹${pricing.taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
    `• *Estimated Grand Total:* *₹${pricing.estimatedTotal.toLocaleString('en-IN')}*\n\n` +
    `_Note: Illustrative estimate valid for 24 hours. Please find your itemized PDF quotation attached below._`;

  logger.info(`Agent 3 generated quote for ${product.productId}: INR ${pricing.estimatedTotal}`);

  return {
    success: true,
    product,
    pricing,
    pdfPath,
    summaryText,
  };
}
