import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { emitFlowEvent } from '../utils/flowEmitter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CATALOGUE_PATH = path.resolve(__dirname, '../data/catalogue.json');

let cachedCatalogue = null;

export function loadCatalogue() {
  if (!cachedCatalogue) {
    const raw = fs.readFileSync(CATALOGUE_PATH, 'utf-8');
    cachedCatalogue = JSON.parse(raw);
  }
  return cachedCatalogue;
}

export function getProductById(productId) {
  if (!productId) return null;
  const catalogue = loadCatalogue();
  return (
    catalogue.find(
      (item) => item.productId.toUpperCase() === String(productId).trim().toUpperCase()
    ) || null
  );
}

/**
 * Deterministic catalogue search and relevance ranking.
 * Filters by strict criteria (category, purity, budget with 10% tolerance)
 * and ranks by style and occasion match.
 */
export function searchCatalogue(requirements = {}, limit = 3) {
  emitFlowEvent({
    step: 'catalogue_search',
    from: 'agent_research',
    to: 'catalogue',
    status: 'active',
    label: `Searching catalogue (${requirements.category || 'all'})`,
  });
  const catalogue = loadCatalogue();

  const category = requirements.category?.toLowerCase().trim() || null;
  const purity = requirements.purity?.toUpperCase().trim() || null;
  const budget = typeof requirements.budget === 'number' && requirements.budget > 0
    ? requirements.budget
    : null;
  const occasion = requirements.occasion?.toLowerCase().trim() || null;
  const style = requirements.style?.toLowerCase().trim() || null;

  // Step 1: Filter hard constraints
  const candidates = catalogue.filter((item) => {
    if (category) {
      // Handle plural/singular variations like "earring" vs "earrings" or "bangles" vs "bangle"
      const normalizedItemCat = item.category.toLowerCase();
      if (
        !normalizedItemCat.includes(category) &&
        !category.includes(normalizedItemCat)
      ) {
        return false;
      }
    }

    if (purity && item.purity.toUpperCase() !== purity) {
      return false;
    }

    // Allow up to 10% buffer above stated budget so near-matches aren't hidden
    if (budget && item.baseEstimateInr > budget * 1.1) {
      return false;
    }

    return true;
  });

  // Step 2: Score candidates by soft preferences (style, occasion, budget proximity)
  const scored = candidates.map((item) => {
    let score = 10;

    if (style && item.style.toLowerCase().includes(style)) {
      score += 5;
    }

    if (
      occasion &&
      Array.isArray(item.occasions) &&
      item.occasions.some((occ) => occ.toLowerCase().includes(occasion))
    ) {
      score += 4;
    }

    // Prefer items comfortably within budget over items slightly over budget
    if (budget) {
      if (item.baseEstimateInr <= budget) {
        score += 3;
      } else {
        score -= 2;
      }
    }

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.baseEstimateInr - b.item.baseEstimateInr);

  return scored.slice(0, limit).map((entry) => entry.item);
}