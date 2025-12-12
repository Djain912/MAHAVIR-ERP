import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  const c = await CashCollection.findOne().sort({ createdAt: -1 });
  console.log('totalCashCollected:', c.totalCashCollected);
  console.log('grandTotals.totalCashCollected:', c.grandTotals?.totalCashCollected);
  console.log('denominations count:', c.denominations?.length);
  await mongoose.disconnect();
}

check();
