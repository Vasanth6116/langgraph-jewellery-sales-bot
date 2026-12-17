import { END } from '@langchain/langgraph';
import { logger } from '../utils/logger.js';

/**
 * Routes from START based on what action the user performed.
 */
export function routeEntryAction(state) {
  logger.debug(`[Graph:routeEntryAction] userAction=${state.userAction}`);

  if (state.userAction === 'SELECT_PRODUCT') {
    return 'sales';
  }

  if (state.userAction === 'STATUS_UPDATE') {
    return 'relationship';
  }

  return 'understand';
}

/**
 * Conditional edge after Customer Understanding Agent:
 * - If requirements are complete -> proceed to Product Research Agent ("research")
 * - If incomplete -> stop graph and return clarification question to customer (END)
 */
export function routeAfterUnderstanding(state) {
  if (state.isComplete) {
    logger.debug('[Graph:routeAfterUnderstanding] Requirements complete -> routing to research');
    return 'research';
  }

  logger.debug('[Graph:routeAfterUnderstanding] Missing info -> routing to END for clarification');
  return END;
}