/**
 * FIX ZERO GRANDTOTALS - Direct fix for collections with zero grandTotals
 * Problem: 192 collections have grandTotals.totalCashCollected = 0 but should have values
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixZeroGrandTotals() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find ALL collections with zero grandTotals.totalCashCollected
    const collectionsToFix = await CashCollections.find({
      'grandTotals.totalCashCollected': 0
    }).toArray();

    console.log(`📊 Found ${collectionsToFix.length} collections with zero grandTotals.totalCashCollected\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ All collections already fixed!');
      await mongoose.disconnect();
      process.exit(0);
    }

    let fixed = 0;
    const batch = 50;

    // Process in batches
    for (let i = 0; i < collectionsToFix.length; i += batch) {
      const batchCollections = collectionsToFix.slice(i, i + batch);
      
      for (const col of batchCollections) {
        // Use totalCashCollected directly (it already has the value)
        const totalCash = col.totalCashCollected || 0;
        
        const result = await CashCollections.updateOne(
          { _id: col._id },
          {
            $set: {
              'grandTotals.totalCashCollected': totalCash,
              'grandTotals.totalChequeCollected': col.grandTotals?.totalChequeCollected || 0,
              'grandTotals.totalCreditGiven': col.grandTotals?.totalCreditGiven || 0,
              'grandTotals.totalCreditReceived': col.grandTotals?.totalCreditReceived || 0,
              'grandTotals.totalBounceReceived': col.grandTotals?.totalBounceReceived || 0,
              'grandTotals.totalCollected': (totalCash || 0) + 
                (col.grandTotals?.totalChequeCollected || 0) + 
                (col.grandTotals?.totalCreditReceived || 0)
            }
          }
        );

        if (result.modifiedCount > 0) {
          fixed++;
        }
      }

      console.log(`✅ Processed ${Math.min(i + batch, collectionsToFix.length)}/${collectionsToFix.length}`);
    }

    console.log(`\n========================================`);
    console.log(`✅ Successfully fixed: ${fixed} collections`);
    console.log(`========================================`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

fixZeroGrandTotals();
