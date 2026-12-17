import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export async function connectDB() {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.MONGODB_URI);
    logger.info('Connected to MongoDB Atlas successfully');
  } catch (error) {
    logger.error('Failed to connect to MongoDB Atlas', error.message);
    throw error;
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB Atlas');
}