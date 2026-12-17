import crypto from 'crypto';
import { Enquiry } from '../models/Enquiry.js';
import { emitFlowEvent } from '../utils/flowEmitter.js';

function generateEnquiryId() {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ENQ-${datePart}-${randomPart}`;
}

export async function createNewEnquiry(telegramChatId) {
  const enquiryId = generateEnquiryId();
  const enquiry = await Enquiry.create({
    enquiryId,
    telegramChatId: String(telegramChatId),
    status: 'NEW',
  });
  emitFlowEvent({
    step: 'db_create_enquiry',
    from: 'backend',
    to: 'mongodb',
    status: 'completed',
    enquiryId,
    label: 'MongoDB: Created enquiry',
  });
  return enquiry;
}

export async function getOrCreateActiveEnquiry(telegramChatId) {
  const chatIdStr = String(telegramChatId);

  const existing = await Enquiry.findOne({
    telegramChatId: chatIdStr,
    status: { $nin: ['CONVERTED', 'NOT_INTERESTED'] },
  }).sort({ updatedAt: -1 });

  if (existing) {
    emitFlowEvent({
      step: 'db_find_enquiry',
      from: 'backend',
      to: 'mongodb',
      status: 'completed',
      enquiryId: existing.enquiryId,
      label: 'MongoDB: Loaded active enquiry',
    });
    return existing;
  }

  return createNewEnquiry(chatIdStr);
}

export async function getEnquiryById(enquiryId) {
  return Enquiry.findOne({ enquiryId });
}

export async function appendConversationTurn(enquiryId, role, content) {
  const updated = await Enquiry.findOneAndUpdate(
    { enquiryId },
    {
      $push: {
        conversationHistory: {
          role,
          content,
          timestamp: new Date(),
        },
      },
    },
    { returnDocument: 'after' }
  );
  emitFlowEvent({
    step: 'db_append_turn',
    from: 'backend',
    to: 'mongodb',
    status: 'completed',
    enquiryId,
    label: `MongoDB: Saved ${role} turn`,
  });
  return updated;
}

export async function updateEnquiryFields(enquiryId, updates) {
  return Enquiry.findOneAndUpdate(
    { enquiryId },
    { $set: updates },
    { returnDocument: 'after' }
  );
}