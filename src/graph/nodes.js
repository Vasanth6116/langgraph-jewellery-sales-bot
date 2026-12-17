import { runCustomerUnderstandingAgent } from '../agents/understanding.agent.js';
import { runProductResearchAgent } from '../agents/research.agent.js';
import { runSalesAgent } from '../agents/sales.agent.js';
import { handlePostQuoteCustomerAction } from '../agents/relationship.agent.js';
import { scheduleFollowUpJob } from '../jobs/followup.queue.js';
import { logger } from '../utils/logger.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

/**
 * Node 1: Customer Understanding Agent
 */
export async function understandNode(state) {
  logger.debug(`[Graph:understandNode] Running for ${state.enquiryId}`);
  emitFlowEvent({
    step: 'understand_start',
    from: 'orchestrator',
    to: 'agent_understand',
    status: 'active',
    enquiryId: state.enquiryId,
    label: 'Understanding customer requirements',
  });

  const result = await runCustomerUnderstandingAgent({
    incomingText: state.incomingText,
    existingRequirements: state.requirements,
    conversationHistory: state.conversationHistory,
  });

  if (!result.isComplete) {
    emitFlowEvent({
      step: 'understand_complete',
      from: 'agent_understand',
      to: 'orchestrator',
      status: 'completed',
      enquiryId: state.enquiryId,
      label: 'Needs clarification from customer',
    });
    return {
      requirements: result.requirements,
      isComplete: false,
      missingRequirements: result.missingFields,
      nextStatus: 'CLARIFYING',
      responseType: 'TEXT',
      responseText:
        result.clarificationQuestion ||
        'Could you share a bit more detail—such as the jewellery type, preferred gold purity (22K/18K), or approximate budget?',
    };
  }

  emitFlowEvent({
    step: 'understand_complete',
    from: 'agent_understand',
    to: 'orchestrator',
    status: 'completed',
    enquiryId: state.enquiryId,
    label: 'Requirements extracted',
  });

  return {
    requirements: result.requirements,
    isComplete: true,
    missingRequirements: [],
    nextStatus: 'CLARIFYING',
  };
}

/**
 * Node 2: Product Research Agent
 */
export async function researchNode(state) {
  logger.debug(`[Graph:researchNode] Searching catalogue for ${state.enquiryId}`);
  emitFlowEvent({
    step: 'research_start',
    from: 'orchestrator',
    to: 'agent_research',
    status: 'active',
    enquiryId: state.enquiryId,
    label: 'Searching jewellery catalogue',
  });

  const research = await runProductResearchAgent(state.requirements);

  emitFlowEvent({
    step: 'research_complete',
    from: 'agent_research',
    to: 'orchestrator',
    status: 'completed',
    enquiryId: state.enquiryId,
    label: `Found ${research.products?.length || 0} matching products`,
  });

  if (!research.found || research.products.length === 0) {
    return {
      matchedProducts: [],
      nextStatus: 'CLARIFYING',
      responseType: 'TEXT',
      responseText: research.message,
    };
  }

  return {
    matchedProducts: research.products,
    nextStatus: 'PRODUCTS_SENT',
    responseType: 'PRODUCTS',
    responseText: research.message,
  };
}

/**
 * Node 3: Sales Agent + Schedule 24h Follow-Up Job
 */
export async function salesNode(state) {
  logger.debug(`[Graph:salesNode] Generating quote for ${state.enquiryId} (${state.selectedProductId})`);
  emitFlowEvent({
    step: 'sales_start',
    from: 'orchestrator',
    to: 'agent_sales',
    status: 'active',
    enquiryId: state.enquiryId,
    label: `Generating quote for ${state.selectedProductId}`,
  });

  const quoteResult = await runSalesAgent({
    enquiryId: state.enquiryId,
    selectedProductId: state.selectedProductId,
  });

  if (!quoteResult.success) {
    return {
      nextStatus: 'PRODUCTS_SENT',
      responseType: 'TEXT',
      responseText: quoteResult.errorMessage,
    };
  }

  // Schedule BullMQ delayed 24-hour follow-up job
  const followUpJobId = await scheduleFollowUpJob({
    enquiryId: state.enquiryId,
    telegramChatId: state.telegramChatId,
    productId: quoteResult.product.productId,
  });

  emitFlowEvent({
    step: 'sales_complete',
    from: 'agent_sales',
    to: 'orchestrator',
    status: 'completed',
    enquiryId: state.enquiryId,
    label: 'Quotation generated & follow-up scheduled',
  });

  return {
    selectedProduct: quoteResult.product,
    pricingDetails: quoteResult.pricing,
    quotationPdfPath: quoteResult.pdfPath,
    followUpJobId,
    nextStatus: 'QUOTATION_SENT',
    responseType: 'QUOTATION',
    responseText: quoteResult.summaryText,
  };
}

/**
 * Node 4: Customer Relationship Agent (Post-Quote Status Updates)
 */
export async function relationshipNode(state) {
  logger.debug(`[Graph:relationshipNode] Updating status for ${state.enquiryId} -> ${state.targetStatus}`);
  emitFlowEvent({
    step: 'relationship_start',
    from: 'orchestrator',
    to: 'agent_relationship',
    status: 'active',
    enquiryId: state.enquiryId,
    label: `Handling status: ${state.targetStatus}`,
  });

  const outcome = await handlePostQuoteCustomerAction({
    enquiryId: state.enquiryId,
    actionStatus: state.targetStatus,
    product: state.selectedProduct,
  });

  emitFlowEvent({
    step: 'relationship_complete',
    from: 'agent_relationship',
    to: 'orchestrator',
    status: 'completed',
    enquiryId: state.enquiryId,
    label: `Status updated to ${outcome.nextStatus}`,
  });

  return {
    nextStatus: outcome.nextStatus,
    responseType: 'TEXT',
    responseText: outcome.replyText,
  };
}