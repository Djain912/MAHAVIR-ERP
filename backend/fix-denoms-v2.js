import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function fix() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  // Find collections where nested is empty but root denominations exist
  const collections = await CashCollection.find({
    denominations: { $exists: true, $ne: [] }
  });
  
  console.log(`Found ${collections.length} collections with root denominations`);
  
  let fixed = 0;
  let errors = 0;
  
  for (const coll of collections) {
    try {
      const rootCash = coll.denominations.reduce((sum, d) => sum + d.totalValue, 0);
      const nestedCash = (coll.picklistCollection?.cashCollection?.totalCash || 0) +
                         (coll.manualProductsCollection?.cashCollection?.totalCash || 0) +
                         (coll.counterSalesCollection?.totalCashCollected || 0);
      
      console.log(`\nCollection ${coll._id}`);
      console.log(`  Root denominations: ₹${rootCash}`);
      console.log(`  Nested cash: ₹${nestedCash}`);
      
      if (nestedCash === 0 && rootCash > 0) {
        // Trigger pre-save hook by calling save
        await coll.save();
        console.log(`  ✅ Recalculated and saved`);
        
        // Verify
        const updated = await CashCollection.findById(coll._id);
        console.log(`  New totalCashCollected: ₹${updated.totalCashCollected}`);
        console.log(`  New grandTotals.totalCashCollected: ₹${updated.grandTotals.totalCashCollected}`);
        fixed++;
      } else {
        console.log(`  ⏭️  Skipped (nested has value or root is empty)`);
      }
    } catch (err) {
      console.error(`  ❌ Error:`, err.message);
      errors++;
    }
  }
  
  console.log(`\n✅ Fixed: ${fixed}, Errors: ${errors}`);
  await mongoose.disconnect();
}

fix();
