import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { PRICING_CONFIG } from '../config/pricing.config.js';
import { logger } from '../utils/logger.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

const require = createRequire(import.meta.url);
const PDFDocument = require('pdfkit');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMP_DIR = path.resolve(__dirname, '../../temp');

function formatInr(amount) {
  return `INR ${Number(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function generateQuotationPdf({ enquiryId, product, pricing }) {
  emitFlowEvent({
    step: 'pdf_generate',
    from: 'agent_sales',
    to: 'pdf',
    status: 'active',
    enquiryId,
    label: `Generating PDF quotation (${product.productId})`,
  });
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }

  const safeEnq = enquiryId.replace(/[^a-zA-Z0-9-_]/g, '');
  const safeProd = product.productId.replace(/[^a-zA-Z0-9-_]/g, '');
  const fileName = `Quotation-${safeEnq}-${safeProd}.pdf`;
  const outputPath = path.join(TEMP_DIR, fileName);

  const generatedDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(outputPath);

    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);

    doc.pipe(stream);

    // --- Header Banner ---
    doc
      .rect(50, 45, 495, 70)
      .fill('#1F2937');

    doc
      .fillColor('#FBBF24')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text(PRICING_CONFIG.shopName, 68, 60);

    doc
      .fillColor('#E5E7EB')
      .fontSize(10)
      .font('Helvetica')
      .text(PRICING_CONFIG.shopTagline, 68, 86)
      .text(PRICING_CONFIG.shopAddress, 68, 100);

    // --- Title & Illustrative Badge ---
    doc
      .fillColor('#111827')
      .fontSize(16)
      .font('Helvetica-Bold')
      .text('ESTIMATED JEWELLERY QUOTATION', 50, 138);

    doc
      .fillColor('#B45309')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text('(ILLUSTRATIVE ESTIMATE — NOT AN OFFICIAL TAX INVOICE)', 50, 159);

    // --- Metadata Box ---
    doc
      .rect(50, 180, 495, 58)
      .strokeColor('#D1D5DB')
      .lineWidth(1)
      .stroke();

    doc
      .fillColor('#374151')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Enquiry Reference:', 65, 193)
      .font('Helvetica')
      .text(enquiryId, 175, 193);

    doc
      .font('Helvetica-Bold')
      .text('Product ID:', 65, 213)
      .font('Helvetica')
      .text(product.productId, 175, 213);

    doc
      .font('Helvetica-Bold')
      .text('Quotation Date:', 330, 193)
      .font('Helvetica')
      .text(generatedDate, 425, 193);

    doc
      .font('Helvetica-Bold')
      .text('Validity:', 330, 213)
      .font('Helvetica')
      .text(`${PRICING_CONFIG.quoteValidityHours} Hours (Illustrative)`, 425, 213);

    // --- Selected Product Details ---
    doc
      .fillColor('#111827')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Selected Design Specifications', 50, 260);

    doc
      .moveTo(50, 277)
      .lineTo(545, 277)
      .strokeColor('#E5E7EB')
      .stroke();

    doc
      .fontSize(10)
      .fillColor('#1F2937')
      .font('Helvetica-Bold')
      .text('Design Name:', 50, 288)
      .font('Helvetica')
      .text(product.name, 165, 288);

    doc
      .font('Helvetica-Bold')
      .text('Category / Style:', 50, 306)
      .font('Helvetica')
      .text(`${product.category.toUpperCase()} (${product.style})`, 165, 306);

    doc
      .font('Helvetica-Bold')
      .text('Gold Purity:', 50, 324)
      .font('Helvetica')
      .text(`${pricing.purity} BIS Hallmarked Gold`, 165, 324);

    doc
      .font('Helvetica-Bold')
      .text('Estimated Weight:', 50, 342)
      .font('Helvetica')
      .text(`${pricing.weightGrams.toFixed(2)} grams`, 165, 342);

    // --- Price Breakdown Table ---
    doc
      .fillColor('#111827')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Illustrative Price Breakdown', 50, 380);

    // Table Header
    doc.rect(50, 400, 495, 24).fill('#F3F4F6');
    doc
      .fillColor('#111827')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Component', 62, 407)
      .text('Calculation Basis', 235, 407)
      .text('Amount', 445, 407);

    const rows = [
      {
        label: 'Gold Value',
        basis: `${pricing.weightGrams.toFixed(2)}g x ${formatInr(pricing.goldRatePerGram)}/g`,
        amount: formatInr(pricing.baseGoldValue),
      },
      {
        label: 'Making Charges',
        basis: `${pricing.makingChargePercent}% on Gold Value`,
        amount: formatInr(pricing.makingCharges),
      },
      {
        label: 'Subtotal',
        basis: 'Gold Value + Making Charges',
        amount: formatInr(pricing.subtotal),
      },
      {
        label: 'Applicable GST',
        basis: `${pricing.gstPercent}% on Subtotal`,
        amount: formatInr(pricing.taxAmount),
      },
    ];

    let currentY = 434;
    for (const row of rows) {
      doc
        .fillColor('#374151')
        .font('Helvetica')
        .fontSize(10)
        .text(row.label, 62, currentY)
        .text(row.basis, 235, currentY)
        .text(row.amount, 435, currentY);

      doc
        .moveTo(50, currentY + 18)
        .lineTo(545, currentY + 18)
        .strokeColor('#F3F4F6')
        .stroke();

      currentY += 26;
    }

    // Grand Total Bar
    doc.rect(50, currentY + 6, 495, 30).fill('#FEF3C7');
    doc
      .fillColor('#92400E')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text('ESTIMATED GRAND TOTAL (ILLUSTRATIVE)', 62, currentY + 15)
      .text(formatInr(pricing.estimatedTotal), 425, currentY + 15);

    // --- Disclaimer Box ---
    const disclaimerY = currentY + 58;
    doc
      .rect(50, disclaimerY, 495, 62)
      .fill('#F9FAFB')
      .strokeColor('#D1D5DB')
      .stroke();

    doc
      .fillColor('#4B5563')
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .text('IMPORTANT DISCLAIMER & VALIDITY NOTE:', 62, disclaimerY + 10)
      .font('Helvetica')
      .text(PRICING_CONFIG.disclaimer, 62, disclaimerY + 23, {
        width: 470,
        lineGap: 2,
      });

    doc.end();
  });

  logger.info(`Generated quotation PDF at ${outputPath}`);
  return outputPath;
}