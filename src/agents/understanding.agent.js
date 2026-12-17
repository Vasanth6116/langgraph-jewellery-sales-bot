import { Type } from '@google/genai';
import { z } from 'zod';
import { generateStructuredJson } from '../services/gemini.service.js';
import { logger } from '../utils/logger.js';

const understandingZodSchema = z.object({
  requirements: z.object({
    category: z
      .enum(['necklace', 'ring', 'bangle', 'earrings', 'pendant', 'bracelet'])
      .nullable(),
    purity: z.enum(['22K', '18K']).nullable(),
    budget: z.number().nullable(),
    occasion: z.string().nullable(),
    style: z.string().nullable(),
    notes: z.string().nullable(),
  }),
  isComplete: z.boolean(),
  missingFields: z.array(z.string()),
  clarificationQuestion: z.string().nullable(),
});

const understandingGeminiSchema = {
  type: Type.OBJECT,
  properties: {
    requirements: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: ['necklace', 'ring', 'bangle', 'earrings', 'pendant', 'bracelet'],
          nullable: true,
        },
        purity: {
          type: Type.STRING,
          enum: ['22K', '18K'],
          nullable: true,
        },
        budget: {
          type: Type.NUMBER,
          nullable: true,
          description: 'Maximum budget in INR as a plain number (e.g., 1.5 lakh = 150000, 50k = 50000).',
        },
        occasion: {
          type: Type.STRING,
          nullable: true,
          description: 'Occasion such as wedding, bridal, daily, office, festive, engagement, party, or gift.',
        },
        style: {
          type: Type.STRING,
          nullable: true,
          description: 'Style such as traditional, antique, modern, or minimalist.',
        },
        notes: {
          type: Type.STRING,
          nullable: true,
          description: 'Any extra preference mentioned by the customer.',
        },
      },
      required: ['category', 'purity', 'budget', 'occasion', 'style', 'notes'],
    },
    isComplete: {
      type: Type.BOOLEAN,
      description:
        'True if category is known AND at least one of budget, purity, or occasion is known. False otherwise.',
    },
    missingFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of important missing details such as category, budget, or purity.',
    },
    clarificationQuestion: {
      type: Type.STRING,
      nullable: true,
      description: 'A polite, concise single question asking for missing details when isComplete is false.',
    },
  },
  required: ['requirements', 'isComplete', 'missingFields', 'clarificationQuestion'],
};

const SYSTEM_INSTRUCTION = `
You are the Customer Understanding Agent for Aura Heritage Jewellers.
Your job is to extract structured jewellery requirements from customer messages while preserving previously collected details.

Rules:
1. Merge new details from the latest message with the "Existing Requirements". If the customer explicitly updates a field (e.g., changes budget or category), overwrite it with the new value.
2. Convert Indian currency expressions into plain numeric INR values:
   - "1.5 lakh" or "1.5L" -> 150000
   - "50k" -> 50000
   - "2 lakhs" -> 200000
3. Map jewellery types strictly to one of: necklace, ring, bangle, earrings, pendant, bracelet. (If the customer says "choker" or "haar", map category to "necklace"; if "jhumkas" or "studs", map to "earrings").
4. Map purity to "22K" or "18K" if mentioned (e.g., "916" -> "22K", "750" -> "18K").
5. Sufficiency Rule (isComplete):
   - Set isComplete = true ONLY when "category" is known AND at least ONE of ("budget", "purity", or "occasion") is known.
   - If "category" is missing, OR if ONLY "category" is known with zero budget/purity/occasion details, set isComplete = false.
6. When isComplete = false, write a friendly, concise 1-2 sentence clarificationQuestion asking for the missing details (such as preferred category, approximate budget, or 22K vs 18K purity).
7. When isComplete = true, set clarificationQuestion = null and missingFields = [].
`.trim();

export async function runCustomerUnderstandingAgent({
  incomingText,
  existingRequirements = {},
  conversationHistory = [],
}) {
  logger.info('Agent 1 (Customer Understanding) analyzing message...');

  const recentHistory = conversationHistory
    .slice(-6)
    .map((turn) => `${turn.role.toUpperCase()}: ${turn.content}`)
    .join('\n');

  const prompt = `
Existing Requirements:
${JSON.stringify(existingRequirements, null, 2)}

Recent Conversation:
${recentHistory || 'None'}

Latest Customer Message:
"${incomingText}"
`.trim();

  const result = await generateStructuredJson({
    systemInstruction: SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: understandingGeminiSchema,
    zodSchema: understandingZodSchema,
    temperature: 0.1,
  });

  logger.info('Agent 1 result', {
    isComplete: result.isComplete,
    requirements: result.requirements,
    missingFields: result.missingFields,
  });

  return result;
}