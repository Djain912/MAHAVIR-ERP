import mongoose from 'mongoose';
import { getDriverMonthlyStats } from './src/services/cashCollectionService.js';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  try {
    console.log('Connecting to database...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected! Fetching monthly stats...');
    const result = await getDriverMonthlyStats(2026, 6);
    console.log('Result length:', result?.drivers?.length || 0);
    console.log('Sample driver:', JSON.stringify(result?.drivers?.[0], null, 2));
  } catch (err) {
    console.error('Error running test:', err);
  } finally {
    await mongoose.disconnect();
  }
}

run();
