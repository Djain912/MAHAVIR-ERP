/**
 * SETTLEMENT DEBUG - Check actual collection structure (Fixed)
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function debugCollections() {
  try {
    console.log('🔌 Connecting...');
    
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Get ANY recent collection to inspect
    const sample = await CashCollections.findOne(
      { collectionDate: { $gte: new Date('2026-03-25') } },
      { projection: { 
        totalCashCollected: 1, 
        totalCash: 1,
        grandTotals: 1, 
        _id: 1, 
        driverId: 1, 
        collectionDate: 1,
        picklistCollection: 1,
        counterSalesCollection: 1,
        commonCollection: 1
      } }
    );

    if (sample) {
      console.log('📦 Sample Collection (Recent):');
      console.log(JSON.stringify({
        _id: sample._id.toString(),
        date: sample.collectionDate,
        totalCashCollected: sample.totalCashCollected,
        totalCash: sample.totalCash,
        grandTotals: sample.grandTotals,
        hasPicklist: !!sample.picklistCollection,
        hasCounterSales: !!sample.counterSalesCollection,
        hasCommon: !!sample.commonCollection
      }, null, 2));
    } else {
      console.log('⏭️ No recent collections, checking all...');
    }

    // Get another sample
    const sample2 = await CashCollections.findOne({});

    if (sample2) {
      console.log('\n📦 Any Collection Sample:');
      console.log(JSON.stringify({
        _id: sample2._id.toString(),
        date: sample2.collectionDate,
        totalCashCollected: sample2.totalCashCollected,
        totalCash: sample2.totalCash,
        grandTotals: sample2.grandTotals
      }, null, 2));
    }

    // Count collections by different statuses
    console.log('\n📊 Collection Statistics:');
    
    const total = await CashCollections.countDocuments({});
    console.log(`Total collections: ${total}`);

    const withGrandTotals = await CashCollections.countDocuments({ 'grandTotals.totalCashCollected': { $gt: 0 } });
    console.log(`With grandTotals.totalCashCollected > 0: ${withGrandTotals}`);

    const zeroGrandTotals = await CashCollections.countDocuments({ 'grandTotals.totalCashCollected': { $in: [0, null] } });
    console.log(`With grandTotals.totalCashCollected = 0 or null: ${zeroGrandTotals}`);

    const withTotalCash = await CashCollections.countDocuments({ 'totalCashCollected': { $gt: 0 } });
    console.log(`With totalCashCollected > 0: ${withTotalCash}`);

    const zeroTotalCash = await CashCollections.countDocuments({ 'totalCashCollected': { $in: [0, null] } });
    console.log(`With totalCashCollected = 0 or null: ${zeroTotalCash}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

debugCollections();
