import { runProductResearchAgent } from '../agents/research.agent.js';
import { logger } from './logger.js';

async function runPhase6Test() {
  // Test 1: Multiple matches -> ranks & returns verified catalogue objects
  const res1 = await runProductResearchAgent({
    category: 'necklace',
    purity: '22K',
    budget: 200000,
    occasion: 'wedding',
    style: 'traditional',
  });
  logger.info('--- Test 1 (22K Wedding Necklaces <= 2L) ---', {
    found: res1.found,
    count: res1.products.length,
    ids: res1.products.map((p) => `${p.productId} (${p.name})`),
    message: res1.message,
  });

  // Test 2: Single match -> skips extra LLM call and returns directly
  const res2 = await runProductResearchAgent({
    category: 'earrings',
    purity: '18K',
    budget: 30000,
    style: 'minimalist',
  });
  logger.info('--- Test 2 (Single Match Shortcut) ---', {
    found: res2.found,
    count: res2.products.length,
    ids: res2.products.map((p) => p.productId),
    message: res2.message,
  });

  // Test 3: Zero matches -> returns polite refinement prompt
  const res3 = await runProductResearchAgent({
    category: 'bangle',
    purity: '22K',
    budget: 10000,
  });
  logger.info('--- Test 3 (Zero Matches) ---', {
    found: res3.found,
    count: res3.products.length,
    message: res3.message,
  });
}

runPhase6Test().catch((err) => {
  logger.error('Phase 6 test failed', err.message);
  process.exit(1);
});