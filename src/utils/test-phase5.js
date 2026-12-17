import { runCustomerUnderstandingAgent } from '../agents/understanding.agent.js';
import { logger } from './logger.js';

async function runPhase5Test() {
  // Test 1: Incomplete enquiry -> should ask clarification
  const turn1 = await runCustomerUnderstandingAgent({
    incomingText: 'Hi, I am looking for a gold necklace.',
    existingRequirements: {},
    conversationHistory: [],
  });
  logger.info('--- Test 1 (Incomplete Message) ---', turn1);

  // Test 2: Customer replies with budget and purity -> should merge & become complete
  const turn2 = await runCustomerUnderstandingAgent({
    incomingText: '22K gold for my sister wedding, budget around 1.5 lakh',
    existingRequirements: turn1.requirements,
    conversationHistory: [
      { role: 'user', content: 'Hi, I am looking for a gold necklace.' },
      { role: 'assistant', content: turn1.clarificationQuestion || '' },
    ],
  });
  logger.info('--- Test 2 (Merged Multi-Turn Complete) ---', turn2);

  // Test 3: Single-turn complete enquiry with "916" and "50k"
  const turn3 = await runCustomerUnderstandingAgent({
    incomingText: 'Need a 916 gold ring for daily wear under 40k',
    existingRequirements: {},
    conversationHistory: [],
  });
  logger.info('--- Test 3 (Single-Turn Complete) ---', turn3);
}

runPhase5Test().catch((err) => {
  logger.error('Phase 5 test failed', err.message);
  process.exit(1);
});