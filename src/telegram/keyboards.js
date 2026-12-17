import { InlineKeyboard } from 'grammy';

export function buildProductSelectionKeyboard(products = []) {
  const keyboard = new InlineKeyboard();

  for (const product of products) {
    keyboard
      .text(`Select ${product.productId} — ${product.name}`, `select:${product.productId}`)
      .row();
  }

  keyboard.text('🔄 Refine Requirements', 'action:refine');
  return keyboard;
}

export function buildPostQuoteActionKeyboard(enquiryId) {
  return new InlineKeyboard()
    .text('✅ Interested / Confirm Order', `status:${enquiryId}:CONVERTED`)
    .row()
    .text('📞 Request Store Callback', `status:${enquiryId}:CALLBACK_REQUESTED`)
    .row()
    .text('❌ Not Interested', `status:${enquiryId}:NOT_INTERESTED`);
}