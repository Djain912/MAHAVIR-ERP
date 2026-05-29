import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from './src/utils/database.js';
import { getAllCashCollections } from './src/services/cashCollectionService.js';
import mongoose from 'mongoose';

async function run() {
  try {
    console.log('Connecting to database via connectDB...');
    await connectDB();
    console.log('Connected!');

    console.log('Calling getAllCashCollections...');
    const result = await getAllCashCollections({ page: 1, limit: 1000 });
    console.log('Success! Found collections:', result.collections.length);
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('Error stack:', error.stack);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
}

run();
