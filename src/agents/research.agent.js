import { Type } from '@google/genai';
import { z } from 'zod';
import { searchCatalogue } from '../tools/catalogue.tool.js';
import { generateStructuredJson } from '../services/gemini.service.js';
import { logger } from '../utils/logger.js';

const researchZodSchema = z.object({
  selectedProductIds: z.array(z.string()).max(3),
  recommendationIntro: z.string(),
});

const researchGeminiSchema = {
  type: Type.OBJECT,
  properties: {
    selectedProductIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Up to 3 exact productId values chosen strictly from the provided candidate list.',
    },
    recommendationIntro: {
      type: Type.STRING,
      description:
        'A warm, concise 1-2 sentence message presenting these matching designs to the customer.',
    },
  },
  required: ['selectedProductIds', 'recommendationIntro'],
};

const SYSTEM_INSTRUCTION = `
You are the Product Research Agent for Aura Heritage Jewellers.
You are given customer jewellery requirements and a list of REAL matching candidate products retrieved from our catalogue tool.

Strict Rules:
1. Choose up to 3 best-matching productIds from the provided "Candidate Products" list.
2. NEVER invent, alter, or guess a productId. Every ID in selectedProductIds MUST exist verbatim in the Candidate Products list.
3. Do NOT quote custom calculated prices or invent specifications.
4. Write a warm, concise recommendationIntro (1-2 sentences) highlighting how these designs fit the customer's occasion, purity, or style preference.
`.trim();

export async function runProductResearchAgent(requirements = {}) {
  logger.info('Agent 2 (Product Research) searching catalogue...', requirements);

  // Step 1: Deterministic tool lookup (fetch up to 5 candidates for Agent 2 to rank down to top 3)
  const candidates = searchCatalogue(requirements, 5);

  // Step 2: Handle empty results without wasting an LLM call
  if (candidates.length === 0) {
    const budgetText = requirements.budget
      ? ` around ₹${requirements.budget.toLocaleString('en-IN')}`
      : '';
    const purityText = requirements.purity ? ` ${requirements.purity}` : '';
    const categoryText = requirements.category || 'jewellery';

    const noMatchMessage =
      `I checked our collection for a${purityText} ${categoryText}${budgetText}, ` +
      `but we don't currently have an exact match in that combination.\n\n` +
      `Would you like to adjust your budget slightly, explore 18K options, or look at another category?`;

    logger.info('Agent 2 found 0 matching products');
    return {
      found: false,
      products: [],
      message: noMatchMessage,
    };
  }

  // Step 3: If only 1 candidate matches, return it directly without extra LLM latency
  if (candidates.length === 1) {
    const onlyItem = candidates[0];
    logger.info(`Agent 2 found 1 exact match: ${onlyItem.productId}`);
    return {
      found: true,
      products: [onlyItem],
      message: `Here is the best matching design from our collection for your requirements:`,
    };
  }

  // Step 4: Use Gemini to select and introduce the best up to 3 items from verified candidates
  const candidateSummary = candidates.map((p) => ({
    productId: p.productId,
    name: p.name,
    category: p.category,
    purity: p.purity,
    weightGrams: p.weightGrams,
    style: p.style,
    occasions: p.occasions,
    baseEstimateInr: p.baseEstimateInr,
    description: p.description,
  }));

  const prompt = `
Customer Requirements:
${JSON.stringify(requirements, null, 2)}

Candidate Products (REAL CATALOGUE ITEMS):
${JSON.stringify(candidateSummary, null, 2)}
`.trim();

  const decision = await generateStructuredJson({
    systemInstruction: SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: researchGeminiSchema,
    zodSchema: researchZodSchema,
    temperature: 0.2,
  });

  // Step 5: Hydrate strictly from the real candidate map (prevents any hallucinated IDs)
  const candidateMap = new Map(candidates.map((item) => [item.productId, item]));
  let verifiedProducts = decision.selectedProductIds
    .map((id) => candidateMap.get(id))
    .filter(Boolean)
    .slice(0, 3);

  // Fallback safeguard: if Gemini returned an unexpected empty array, take top 3 deterministic candidates
  if (verifiedProducts.length === 0) {
    verifiedProducts = candidates.slice(0, 3);
  }

  logger.info(
    `Agent 2 selected ${verifiedProducts.length} verified products`,
    verifiedProducts.map((p) => p.productId)
  );

  return {
    found: true,
    products: verifiedProducts,
    message: decision.recommendationIntro,
  };
}