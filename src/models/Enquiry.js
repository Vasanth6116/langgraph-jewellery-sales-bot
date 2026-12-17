import mongoose from 'mongoose';

const conversationTurnSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const enquirySchema = new mongoose.Schema(
  {
    enquiryId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    telegramChatId: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: [
        'NEW',
        'CLARIFYING',
        'PRODUCTS_SENT',
        'QUOTATION_SENT',
        'CALLBACK_REQUESTED',
        'FOLLOWED_UP',
        'CONVERTED',
        'NOT_INTERESTED',
      ],
      default: 'NEW',
    },
    requirements: {
      category: { type: String, default: null },
      purity: { type: String, default: null },
      budget: { type: Number, default: null },
      occasion: { type: String, default: null },
      style: { type: String, default: null },
      notes: { type: String, default: null },
    },
    missingRequirements: {
      type: [String],
      default: [],
    },
    matchedProducts: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    selectedProduct: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    pricingDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    quotationSentAt: {
      type: Date,
      default: null,
    },
    followUpScheduled: {
      type: Boolean,
      default: false,
    },
    followUpSentAt: {
      type: Date,
      default: null,
    },
    followUpJobId: {
      type: String,
      default: null,
    },
    conversationHistory: {
      type: [conversationTurnSchema],
      default: [],
    },
    lastProcessedUpdateId: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Enquiry = mongoose.model('Enquiry', enquirySchema);