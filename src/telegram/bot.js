import { Bot } from 'grammy';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let botInstance = null;

export function initTelegramBot() {
  if (botInstance) {
    return botInstance;
  }

  botInstance = new Bot(env.TELEGRAM_BOT_TOKEN);

  botInstance.catch((err) => {
    logger.error('Telegram Bot middleware error', err.message);
  });

  logger.info('Telegram Bot initialized (grammY)');
  return botInstance;
}

export function startTelegramPolling(bot) {
  // Start long polling in the background without blocking startup
  bot.start({
    onStart: (botInfo) => {
      logger.info(`Telegram Bot @${botInfo.username} is polling for updates`);
    },
  });
}

export function getTelegramBot() {
  if (!botInstance) {
    throw new Error('Telegram Bot has not been initialized yet');
  }
  return botInstance;
}

export async function stopTelegramBot() {
  if (botInstance) {
    await botInstance.stop();
    logger.info('Telegram Bot polling stopped');
    botInstance = null;
  }
}