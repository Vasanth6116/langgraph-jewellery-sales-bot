import { loadCatalogue, searchCatalogue, getProductById } from '../tools/catalogue.tool.js';
import { logger } from './logger.js';

const allItems = loadCatalogue();
logger.info(`Loaded ${allItems.length} products from catalogue.json`);

// Test 1: Bridal 22K necklace around ₹1.5 lakh
const weddingNecklaces = searchCatalogue({
  category: 'necklace',
  purity: '22K',
  budget: 150000,
  occasion: 'wedding',
  style: 'traditional',
});
logger.info(
  `Test 1 (22K Wedding Necklace <= 1.5L): Found ${weddingNecklaces.length} matches`,
  weddingNecklaces.map((p) => `${p.productId}: ${p.name} (₹${p.baseEstimateInr})`)
);

// Test 2: 18K minimalist earrings under ₹30,000
const dailyEarrings = searchCatalogue({
  category: 'earrings',
  purity: '18K',
  budget: 30000,
  style: 'minimalist',
});
logger.info(
  `Test 2 (18K Minimalist Earrings <= 30k): Found ${dailyEarrings.length} matches`,
  dailyEarrings.map((p) => `${p.productId}: ${p.name} (₹${p.baseEstimateInr})`)
);

// Test 3: Impossible budget (should return 0 matches cleanly)
const impossible = searchCatalogue({
  category: 'necklace',
  purity: '22K',
  budget: 5000,
});
logger.info(`Test 3 (Impossible 5k 22K necklace): Found ${impossible.length} matches`);

// Test 4: Direct lookup by ID
const single = getProductById('PRD-001');
logger.info(`Test 4 (Lookup PRD-001): ${single?.name} | Weight: ${single?.weightGrams}g`);