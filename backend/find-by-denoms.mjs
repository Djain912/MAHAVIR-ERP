/**
 * FIND COLLECTION - By denominations matching your screenshot
 * Looking for: 500×93, 200×88, 100×37, 50×37, 20×63, 10×24
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function findByDenominations() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Search for collection with these denominations
    const collections = await CashCollections.find({
      'picklistCollection.cashCollection.denominations': {
        $elemMatch: { noteValue: 500, noteCount: 93 }
      }
    }).limit(5).toArray();

    console.log(`📊 Found ${collections.length} collection(s) with ₹500×93\n`);

    for (const col of collections) {
      console.log(`========================================`);
      console.log(`ID: ${col._id.toString()}`);
      console.log(`Date: ${col.collectionDate}`);
      console.log(`Driver Name: ${col.driverName || col.driverId?.name || 'N/A'}`);
      console.log(`\n💰 Cash Totals:`);
      console.log(`  totalCashCollected: ₹${col.totalCashCollected || 0}`);
      console.log(`  grandTotals.totalCashCollected: ₹${col.grandTotals?.totalCashCollected || 0}`);
      
      // Show denominations
      const denoms = col.picklistCollection?.cashCollection?.denominations || [];
      const coins = col.picklistCollection?.cashCollection?.coins || 0;
      
      console.log(`\n📦 Denominations:`);
      let total = 0;
      denoms.forEach(d => {
        const amount = d.noteValue * d.noteCount;
        console.log(`  ₹${d.noteValue}×${d.noteCount} = ₹${amount.toLocaleString()}`);
        total += amount;
      });
      if (coins) {
        console.log(`  Coins: ₹${coins}`);
        total += coins;
      }
      console.log(`  TOTAL: ₹${total.toLocaleString()}`);
      
      console.log(`\n📊 Field states:`);
      console.log(`  picklistCollection.cashCollection.totalCash: ₹${col.picklistCollection?.cashCollection?.totalCash || 0}`);
      console.log(`  counterSalesCollection.totalCashCollected: ₹${col.counterSalesCollection?.totalCashCollected || 0}`);
      console.log(`  commonCollection.totalCash: ₹${col.commonCollection?.totalCash || 0}`);
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

findByDenominations();
