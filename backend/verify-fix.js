import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function verify() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const c = await CashCollection.findById('693a619a71883bfb37506c9c');
  
  console.log('=== Dashboard Reading ===');
  console.log('totalCashCollected (legacy):', c.totalCashCollected);
  console.log('grandTotals.totalCashCollected:', c.grandTotals.totalCashCollected);
  
  console.log('\n=== Nested Structure ===');
  console.log('picklistCollection.cashCollection.totalCash:', c.picklistCollection?.cashCollection?.totalCash);
  console.log('manualProductsCollection.cashCollection.totalCash:', c.manualProductsCollection?.cashCollection?.totalCash);
  
  console.log('\n=== Root Level ===');
  console.log('denominations:', c.denominations?.length, 'items');
  if (c.denominations?.length) {
    const total = c.denominations.reduce((sum, d) => sum + d.totalValue, 0);
    console.log('denominations total:', total);
  }
  
  await mongoose.disconnect();
}

verify();
