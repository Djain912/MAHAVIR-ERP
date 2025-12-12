import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const c = await CashCollection.findById('693a619a71883bfb37506c9c');
  
  console.log('Root-level this.denominations:', c.denominations?.length, 'items');
  console.log('picklistCollection.denominations:', c.picklistCollection?.denominations?.length, 'items');
  console.log('manualProductsCollection.denominations:', c.manualProductsCollection?.denominations?.length, 'items');
  
  console.log('\n=== Are they arrays? ===');
  console.log('root isArray:', Array.isArray(c.denominations));
  console.log('picklist isArray:', Array.isArray(c.picklistCollection?.denominations));
  
  if (Array.isArray(c.denominations)) {
    const total = c.denominations.reduce((sum, d) => sum + d.totalValue, 0);
    console.log('Root denominations total:', total);
  }
  
  await mongoose.disconnect();
}

check();
