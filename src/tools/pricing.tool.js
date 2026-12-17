import { PRICING_CONFIG } from '../config/pricing.config.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

/**
 * Deterministic quotation calculator.
 * Formula:
 *   1. baseGoldValue   = weightGrams * goldRatePerGram
 *   2. makingCharges   = baseGoldValue * (makingChargePercent / 100)
 *   3. subtotal        = baseGoldValue + makingCharges
 *   4. taxAmount       = subtotal * (gstPercent / 100)
 *   5. estimatedTotal  = Math.round(subtotal + taxAmount)
 */
export function calculateProductQuotation(product) {
  emitFlowEvent({
    step: 'pricing_calc',
    from: 'agent_sales',
    to: 'pricing',
    status: 'active',
    label: `Calculating ${product?.purity || ''} pricing`,
  });
  if (!product || !product.purity || typeof product.weightGrams !== 'number') {
    throw new Error('Invalid product object passed to pricing calculator');
  }

  const purityKey = product.purity.toUpperCase();
  const goldRatePerGram = PRICING_CONFIG.goldRatesPerGram[purityKey];

  if (!goldRatePerGram) {
    throw new Error(`Unsupported gold purity "${product.purity}" for pricing`);
  }

  const weightGrams = product.weightGrams;
  const makingChargePercent = product.makingChargePercent ?? 12;
  const gstPercent = PRICING_CONFIG.gstPercent;

  const baseGoldValue = roundMoney(weightGrams * goldRatePerGram);
  const makingCharges = roundMoney(baseGoldValue * (makingChargePercent / 100));
  const subtotal = roundMoney(baseGoldValue + makingCharges);
  const taxAmount = roundMoney(subtotal * (gstPercent / 100));
  const estimatedTotal = Math.round(subtotal + taxAmount);

  return {
    isIllustrativeEstimate: true,
    currency: PRICING_CONFIG.currencyCode,
    purity: purityKey,
    weightGrams,
    goldRatePerGram,
    baseGoldValue,
    makingChargePercent,
    makingCharges,
    subtotal,
    gstPercent,
    taxAmount,
    estimatedTotal,
    calculatedAt: new Date().toISOString(),
    disclaimer: PRICING_CONFIG.disclaimer,
  };
}