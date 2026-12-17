import fs from 'fs';
import { getProductById } from '../tools/catalogue.tool.js';
import { calculateProductQuotation } from '../tools/pricing.tool.js';
import { generateQuotationPdf } from '../services/pdf.service.js';
import { logger } from './logger.js';

async function runPhase8Test() {
  const product = getProductById('PRD-001');
  if (!product) {
    throw new Error('PRD-001 not found in catalogue');
  }

  const pricing = calculateProductQuotation(product);
  logger.info('Calculated deterministic quotation pricing:', pricing);

  const pdfPath = await generateQuotationPdf({
    enquiryId: 'ENQ-TEST-2026',
    product,
    pricing,
  });

  const stats = fs.statSync(pdfPath);
  logger.info(`Verified PDF exists on disk (${stats.size} bytes): ${pdfPath}`);
}

runPhase8Test().catch((err) => {
  logger.error('Phase 8 test failed', err.message);
  process.exit(1);
});