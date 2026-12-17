import fs from 'fs';
import path from 'path';
import { InputFile } from 'grammy';
import { isDuplicateUpdate } from '../utils/deduplicator.js';
import {
  createNewEnquiry,
  getEnquiryById,
  getOrCreateActiveEnquiry,
  appendConversationTurn,
} from '../services/enquiry.service.js';
import { jewelleryWorkflow } from '../graph/workflow.js';
import {
  buildProductSelectionKeyboard,
  buildPostQuoteActionKeyboard,
} from './keyboards.js';
import { logger } from '../utils/logger.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

async function sendProductMatchesToTelegram(ctx, resultState) {
  await ctx.reply(resultState.responseText);

  for (const product of resultState.matchedProducts) {
    const caption =
      `*${product.name}* (\`${product.productId}\`)\n` +
      `• *Purity:* ${product.purity} Gold\n` +
      `• *Approx. Weight:* ${product.weightGrams}g\n` +
      `• *Style:* ${product.style}\n` +
      `• *Illustrative Estimate:* ~₹${product.baseEstimateInr.toLocaleString('en-IN')}\n\n` +
      `_${product.description}_`;

    try {
      await ctx.replyWithPhoto(product.imageUrl, {
        caption,
        parse_mode: 'Markdown',
      });
    } catch (photoError) {
      logger.warn(`Failed to send photo for ${product.productId}, falling back to text`, photoError.message);
      await ctx.reply(caption, { parse_mode: 'Markdown' });
    }
  }

  const keyboard = buildProductSelectionKeyboard(resultState.matchedProducts);
  await ctx.reply(
    'Tap a design below to generate an itemized PDF quotation, or refine your search:',
    { reply_markup: keyboard }
  );
}

async function handleProductSelection(ctx, enquiry, productId) {
  await ctx.replyWithChatAction('upload_document');

  emitFlowEvent({
    step: 'workflow_invoke',
    from: 'backend',
    to: 'orchestrator',
    status: 'active',
    enquiryId: enquiry.enquiryId,
    label: `Invoke LangGraph (SELECT_PRODUCT: ${productId})`,
    meta: { productId },
  });

  const resultState = await jewelleryWorkflow.invoke({
    telegramChatId: String(ctx.chat.id),
    enquiryId: enquiry.enquiryId,
    userAction: 'SELECT_PRODUCT',
    selectedProductId: productId,
    requirements: enquiry.requirements || {},
    matchedProducts: enquiry.matchedProducts || [],
  });

  if (resultState.responseType !== 'QUOTATION' || !resultState.quotationPdfPath) {
    await ctx.reply(resultState.responseText, { parse_mode: 'Markdown' });
    return;
  }

  // Persist selected product, pricing breakdown, quote status, and BullMQ job metadata
  enquiry.selectedProduct = resultState.selectedProduct;
  enquiry.pricingDetails = resultState.pricingDetails;
  enquiry.status = resultState.nextStatus;
  enquiry.quotationSentAt = new Date();
  enquiry.followUpScheduled = Boolean(resultState.followUpJobId);
  enquiry.followUpJobId = resultState.followUpJobId || null;
  await enquiry.save();

  await appendConversationTurn(enquiry.enquiryId, 'assistant', resultState.responseText);

  const pdfPath = resultState.quotationPdfPath;
  const pdfFileName = path.basename(pdfPath);

  try {
    await ctx.reply(resultState.responseText, { parse_mode: 'Markdown' });

    await ctx.replyWithDocument(new InputFile(pdfPath, pdfFileName), {
      caption: `Estimated Quotation for ${resultState.selectedProduct.name} (${enquiry.enquiryId})`,
      reply_markup: buildPostQuoteActionKeyboard(enquiry.enquiryId),
    });

    emitFlowEvent({
      step: 'telegram_out_pdf',
      from: 'backend',
      to: 'telegram',
      status: 'completed',
      enquiryId: enquiry.enquiryId,
      label: `Sent PDF Quotation (${pdfFileName})`,
      meta: { productId },
    });

    logger.info(`[${enquiry.enquiryId}] Sent PDF quotation ${pdfFileName} to Telegram`);
  } finally {
    fs.promises.unlink(pdfPath).catch((err) => {
      logger.warn(`Could not delete temp PDF ${pdfPath}`, err.message);
    });
  }
}

export function registerTelegramHandlers(bot) {
  // Global duplicate-update guard
  bot.use(async (ctx, next) => {
    if (isDuplicateUpdate(ctx.update.update_id)) {
      logger.warn(`Skipping duplicate update ${ctx.update.update_id}`);
      return;
    }
    await next();
  });

  // Handle /start command
  bot.command('start', async (ctx) => {
    const chatId = ctx.chat.id;

    try {
      const enquiry = await createNewEnquiry(chatId);
      emitFlowEvent({
        step: 'telegram_start',
        from: 'telegram',
        to: 'backend',
        status: 'completed',
        enquiryId: enquiry.enquiryId,
        label: 'New /start session',
      });
      logger.info(`Started new enquiry ${enquiry.enquiryId} for chat ${chatId}`);

      const welcomeText =
        `Welcome to *Aura Heritage Jewellers* ✨\n\n` +
        `I'm your personal jewellery sales assistant (Reference: \`${enquiry.enquiryId}\`).\n\n` +
        `Tell me what you're looking for — for example:\n` +
        `• _"I need a traditional 22K gold necklace for my wedding around ₹1.5 lakh"_\n` +
        `• _"Looking for lightweight 18K earrings under ₹30,000"_\n\n` +
        `How can I help you today?`;

      await ctx.reply(welcomeText, { parse_mode: 'Markdown' });
    } catch (error) {
      logger.error('Error handling /start command', error.message);
      await ctx.reply('Sorry, something went wrong starting your session. Please try /start again.');
    }
  });

  // Handle regular text messages
  bot.on('message:text', async (ctx) => {
    const userText = ctx.message.text.trim();
    if (userText.startsWith('/')) return;

    const chatId = ctx.chat.id;

    try {
      const enquiry = await getOrCreateActiveEnquiry(chatId);

      emitFlowEvent({
        step: 'telegram_in',
        from: 'telegram',
        to: 'backend',
        status: 'active',
        enquiryId: enquiry.enquiryId,
        label: 'Incoming Telegram message',
        meta: { preview: userText.slice(0, 60) },
      });

      if (enquiry.lastProcessedUpdateId === ctx.update.update_id) {
        return;
      }

      enquiry.lastProcessedUpdateId = ctx.update.update_id;
      await enquiry.save();

      await appendConversationTurn(enquiry.enquiryId, 'user', userText);

      // Check if user typed a product ID directly (e.g., "PRD-001")
      const directIdMatch = userText.match(/\b(PRD-\d{3})\b/i);
      if (directIdMatch) {
        const productId = directIdMatch[1].toUpperCase();
        logger.info(`[${enquiry.enquiryId}] User typed product ID ${productId}`);
        await handleProductSelection(ctx, enquiry, productId);
        return;
      }

      logger.info(`[${enquiry.enquiryId}] Invoking LangGraph workflow for: "${userText}"`);
      await ctx.replyWithChatAction('typing');

      emitFlowEvent({
        step: 'workflow_invoke',
        from: 'backend',
        to: 'orchestrator',
        status: 'active',
        enquiryId: enquiry.enquiryId,
        label: 'Invoke LangGraph (MESSAGE)',
      });

      const resultState = await jewelleryWorkflow.invoke({
        telegramChatId: String(chatId),
        enquiryId: enquiry.enquiryId,
        userAction: 'MESSAGE',
        incomingText: userText,
        conversationHistory: enquiry.conversationHistory || [],
        requirements: enquiry.requirements || {},
      });

      enquiry.requirements = resultState.requirements;
      enquiry.missingRequirements = resultState.missingRequirements;
      enquiry.matchedProducts = resultState.matchedProducts;
      enquiry.status = resultState.nextStatus;
      await enquiry.save();

      await appendConversationTurn(enquiry.enquiryId, 'assistant', resultState.responseText);

      if (resultState.responseType === 'PRODUCTS' && resultState.matchedProducts.length > 0) {
        await sendProductMatchesToTelegram(ctx, resultState);
      } else {
        await ctx.reply(resultState.responseText);
      }

      emitFlowEvent({
        step: 'telegram_out',
        from: 'backend',
        to: 'telegram',
        status: 'completed',
        enquiryId: enquiry.enquiryId,
        label: `Sent ${resultState.responseType || 'TEXT'} response`,
      });
    } catch (error) {
      emitFlowEvent({
        step: 'workflow_error',
        from: 'orchestrator',
        to: 'backend',
        status: 'failed',
        enquiryId: 'unknown',
        label: `Workflow error: ${error.message}`,
      });
      logger.error('Error in LangGraph workflow execution', error.message);
      await ctx.reply(
        'I encountered a temporary issue analyzing your request. Please try sending your message again.'
      );
    }
  });

  // Handle inline keyboard button clicks
  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery.data;
    await ctx.answerCallbackQuery();

    const chatId = ctx.chat.id;

    try {
      if (data === 'action:refine') {
        await ctx.reply(
          'Sure! Tell me what you would like to change (for example: a different budget, 18K vs 22K purity, or another category).'
        );
        return;
      }

      if (data.startsWith('select:')) {
        const enquiry = await getOrCreateActiveEnquiry(chatId);
        const productId = data.split(':')[1];
        emitFlowEvent({
          step: 'telegram_callback_select',
          from: 'telegram',
          to: 'backend',
          status: 'active',
          enquiryId: enquiry.enquiryId,
          label: `Selected product ${productId}`,
          meta: { productId },
        });
        await appendConversationTurn(enquiry.enquiryId, 'user', `Selected product ${productId}`);
        await handleProductSelection(ctx, enquiry, productId);
        return;
      }

      if (data.startsWith('status:')) {
        const [, targetEnquiryId, targetStatus] = data.split(':');
        const enquiry =
          (await getEnquiryById(targetEnquiryId)) || (await getOrCreateActiveEnquiry(chatId));

        emitFlowEvent({
          step: 'telegram_callback_status',
          from: 'telegram',
          to: 'backend',
          status: 'active',
          enquiryId: enquiry.enquiryId,
          label: `Status action: ${targetStatus}`,
          meta: { targetStatus },
        });

        emitFlowEvent({
          step: 'workflow_invoke',
          from: 'backend',
          to: 'orchestrator',
          status: 'active',
          enquiryId: enquiry.enquiryId,
          label: `Invoke LangGraph (STATUS_UPDATE: ${targetStatus})`,
        });

        const resultState = await jewelleryWorkflow.invoke({
          telegramChatId: String(chatId),
          enquiryId: enquiry.enquiryId,
          userAction: 'STATUS_UPDATE',
          targetStatus,
          selectedProduct: enquiry.selectedProduct,
        });

        enquiry.status = resultState.nextStatus;
        enquiry.followUpScheduled = false;
        await enquiry.save();

        await appendConversationTurn(enquiry.enquiryId, 'user', `Clicked status: ${targetStatus}`);
        await appendConversationTurn(enquiry.enquiryId, 'assistant', resultState.responseText);

        await ctx.reply(resultState.responseText, { parse_mode: 'Markdown' });
        emitFlowEvent({
          step: 'telegram_out_status',
          from: 'backend',
          to: 'telegram',
          status: 'completed',
          enquiryId: enquiry.enquiryId,
          label: `Sent status update reply`,
        });
      }
    } catch (error) {
      logger.error('Error handling callback query', error.message);
      await ctx.reply('Sorry, something went wrong processing your selection. Please try again.');
    }
  });

  // Handle non-text attachments politely
  bot.on('message', async (ctx) => {
    await ctx.reply(
      'Please send your jewellery enquiry as a text message (for example: "22K gold bangle under ₹80,000").'
    );
  });
}