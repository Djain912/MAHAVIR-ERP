/**
 * Check what values collections with zero grandTotals actually have
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function checkZeroValues() {
  try {
    console.log('🔌 Connecting...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Get samples of collections with zero grandTotals
    const samples = await CashCollections.find({
      'grandTotals.totalCashCollected': 0
    }).limit(5).toArray();

    console.log(`Found ${samples.length} sample collections with zero grandTotals:\n`);

    samples.forEach((col, idx) => {
      console.log(`Sample ${idx + 1}:`);
      console.log(JSON.stringify({
        _id: col._id.toString(),
        date: col.collectionDate,
        totalCashCollected: col.totalCashCollected,
        grandTotals: col.grandTotals,
        hasPicklist: !!col.picklistCollection,
        picklistCash: col.picklistCollection?.cashCollection?.totalCash,
        hasCounterSales: !!col.counterSalesCollection,
        counterSalesCash: col.counterSalesCollection?.totalCashCollected,
        hasCommon: !!col.commonCollection
      }, null, 2));
      console.log('---');
    });

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkZeroValues();
