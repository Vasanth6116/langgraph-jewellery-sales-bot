import { EventEmitter } from 'events';

class FlowEmitter extends EventEmitter {}

export const flowEmitter = new FlowEmitter();
flowEmitter.setMaxListeners(50);

const MAX_RECENT_EVENTS = 100;
const recentEvents = [];

/**
 * Emit a real-time workflow execution event to all connected SSE clients.
 *
 * @param {Object} payload
 * @param {string} payload.step - Execution step identifier (e.g., 'telegram_in', 'understand_start')
 * @param {string} payload.from - Source component node ID
 * @param {string} payload.to - Target component node ID
 * @param {'active'|'completed'|'failed'|'info'} payload.status - Current step status
 * @param {string} [payload.enquiryId] - Enquiry ID for grouping concurrent traces
 * @param {string} [payload.label] - Human-readable status label
 * @param {Object} [payload.meta] - Non-sensitive metadata
 */
export function emitFlowEvent({
  step,
  from,
  to,
  status = 'active',
  enquiryId = 'system',
  label = '',
  meta = {},
}) {
  const event = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    step,
    from,
    to,
    status,
    enquiryId: enquiryId || 'system',
    label,
    meta,
    timestamp: new Date().toISOString(),
  };

  recentEvents.push(event);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.shift();
  }

  flowEmitter.emit('flow', event);
  return event;
}

export function getRecentFlowEvents() {
  return [...recentEvents];
}
