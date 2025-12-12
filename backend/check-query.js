import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  // Get the collection directly
  const c = await CashCollection.findOne().sort({ createdAt: -1 });
  
  console.log('ID:', c._id);
  console.log('Has denominations:', c.denominations && c.denominations.length);
  console.log('Denominations:', JSON.stringify(c.denominations));
  console.log('Has root denoms?', c.denominations && c.denominations.length > 0);
  
  // Check query
  const found = await CashCollection.countDocuments({
    $or: [
      { 'picklistCollection.cashCollection.denominations': { $size: 0 }, 'denominations': { $exists: true, $ne: [] } },
      { 'manualProductsCollection.cashCollection.denominations': { $size: 0 }, 'denominations': { $exists: true, $ne: [] } }
    ]
  });
  
  console.log('\nCollections matching fix query:', found);
  
  await mongoose.disconnect();
}

check();
