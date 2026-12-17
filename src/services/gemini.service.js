import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

async function withRetry(fn, maxRetries = 2) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > maxRetries) {
        throw error;
      }
      const delayMs = 800 * Math.pow(2, attempt - 1);
      logger.warn(`Gemini API call failed (attempt ${attempt}), retrying in ${delayMs}ms...`, error.message);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Generates a strictly typed JSON response validated against both Gemini's
 * responseSchema and a runtime Zod schema.
 */
export async function generateStructuredJson({
  systemInstruction,
  prompt,
  responseSchema,
  zodSchema,
  temperature = 0.1,
}) {
  return withRetry(async () => {
    emitFlowEvent({
      step: 'gemini_json_call',
      from: 'agent_understand',
      to: 'gemini',
      status: 'active',
      label: `Gemini LLM (${env.GEMINI_MODEL})`,
    });
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        temperature,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty response');
    }

    const parsedJson = JSON.parse(rawText);
    emitFlowEvent({
      step: 'gemini_json_done',
      from: 'gemini',
      to: 'agent_understand',
      status: 'completed',
      label: 'Gemini structured JSON ready',
    });
    return zodSchema.parse(parsedJson);
  });
}

/**
 * Generates natural conversational text (used for personalized follow-up messages).
 */
export async function generatePlainText({
  systemInstruction,
  prompt,
  temperature = 0.5,
}) {
  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        temperature,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Gemini returned empty text');
    }
    return text;
  });
}