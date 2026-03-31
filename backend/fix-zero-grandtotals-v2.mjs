/**
 * FIX ZERO GRANDTOTALS - Robust fix with error handling
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixZeroGrandTotals() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected\n');

    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find ALL collections with zero grandTotals.totalCashCollected
    const collectionsToFix = await CashCollections.find({
      'grandTotals.totalCashCollected': 0
    }).toArray();

    console.log(`📊 Found ${collectionsToFix.length} collections with zero grandTotals\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ All collections already fixed!');
      await mongoose.disconnect();
      process.exit(0);
    }

    let fixed = 0;
    let errors = 0;

    // Process each collection
    for (let i = 0; i < collectionsToFix.length; i++) {
      const col = collectionsToFix[i];
      try {
        // Get totalCashCollected from root level
        const totalCash = col.totalCashCollected || 0;
        
        // Update using $set
        const result = await CashCollections.updateOne(
          { _id: col._id },
          {
            $set: {
              'grandTotals': {
                totalCashCollected: totalCash,
                totalChequeCollected: col.grandTotals?.totalChequeCollected || 0,
                totalCreditGiven: col.grandTotals?.totalCreditGiven || 0,
                totalCreditReceived: col.grandTotals?.totalCreditReceived || 0,
                totalBounceReceived: col.grandTotals?.totalBounceReceived || 0,
                totalCollected: totalCash + (col.grandTotals?.totalChequeCollected || 0) + (col.grandTotals?.totalCreditReceived || 0)
              }
            }
          }
        );

        if (result.modifiedCount > 0) {
          fixed++;
        } else if (result.matchedCount > 0) {
          // Matched but not modified (already had same value)
          fixed++;
        }
      } catch (err) {
        errors++;
        console.error(`❌ Error fixing collection ${col._id}:`, err.message);
      }

      if ((i + 1) % 50 === 0 || i === collectionsToFix.length - 1) {
        console.log(`✅ Processed ${i + 1}/${collectionsToFix.length}`);
      }
    }

    console.log(`\n========================================`);
    console.log(`✅ Successfully updated: ${fixed} collections`);
    if (errors > 0) console.log(`❌ Errors: ${errors}`);
    console.log(`========================================`);

    // Verify the fix
    console.log('\n🔍 Verifying fix...');
    const stillZero = await CashCollections.countDocuments({
      'grandTotals.totalCashCollected': 0
    });
    const nonZero = await CashCollections.countDocuments({
      'grandTotals.totalCashCollected': { $gt: 0 }
    });

    console.log(`Before fix: 190 with zero`);
    console.log(`After fix : ${stillZero} with zero, ${nonZero} with values`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  }
}

fixZeroGrandTotals();
