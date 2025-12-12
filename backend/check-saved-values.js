import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const c = await CashCollection.findById('693a619a71883bfb37506c9c');
  
  console.log('=== Full Document Structure ===');
  console.log('totalCashCollected:', c.totalCashCollected);
  console.log('grandTotals:', JSON.stringify(c.grandTotals, null, 2));
  console.log('\npicklistCollection:', JSON.stringify(c.picklistCollection, null, 2));
  console.log('\nRoot denominations count:', c.denominations?.length);
  
  const cash = c.denominations?.reduce((sum, d) => sum + d.totalValue, 0) || 0;
  console.log('Root denominations total:', cash);
  
  await mongoose.disconnect();
}

check();
