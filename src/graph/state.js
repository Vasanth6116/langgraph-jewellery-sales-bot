import { Annotation } from '@langchain/langgraph';

export const WorkflowStateAnnotation = Annotation.Root({
  telegramChatId: Annotation({
    reducer: (_, next) => next,
    default: () => '',
  }),
  enquiryId: Annotation({
    reducer: (_, next) => next,
    default: () => '',
  }),
  userAction: Annotation({
    reducer: (_, next) => next,
    default: () => 'MESSAGE', // 'MESSAGE' | 'SELECT_PRODUCT' | 'STATUS_UPDATE'
  }),
  incomingText: Annotation({
    reducer: (_, next) => next,
    default: () => '',
  }),
  conversationHistory: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),
  requirements: Annotation({
    reducer: (_, next) => next,
    default: () => ({
      category: null,
      purity: null,
      budget: null,
      occasion: null,
      style: null,
      notes: null,
    }),
  }),
  isComplete: Annotation({
    reducer: (_, next) => next,
    default: () => false,
  }),
  missingRequirements: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),
  matchedProducts: Annotation({
    reducer: (_, next) => next,
    default: () => [],
  }),
  selectedProductId: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  selectedProduct: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  pricingDetails: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  quotationPdfPath: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  followUpJobId: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  targetStatus: Annotation({
    reducer: (_, next) => next,
    default: () => null,
  }),
  nextStatus: Annotation({
    reducer: (_, next) => next,
    default: () => 'NEW',
  }),
  responseText: Annotation({
    reducer: (_, next) => next,
    default: () => '',
  }),
  responseType: Annotation({
    reducer: (_, next) => next,
    default: () => 'TEXT', // 'TEXT' | 'PRODUCTS' | 'QUOTATION'
  }),
});