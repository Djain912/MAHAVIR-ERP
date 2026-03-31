/**
 * SETTLEMENT VALUES FIX - Direct MongoDB Query (ES Module)
 * This script directly queries and updates collections
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixSettlementValues() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
    console.log('🔌 Connecting to:', mongoUri);
    
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('✅ Connected to MongoDB');

    // Get collections
    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find collections with zero or missing grand totals but have data in V2 structures
    const collectionsToFix = await CashCollections.find({
      $or: [
        { 'grandTotals.totalCashCollected': { $in: [0, null] } },
        { 'totalCashCollected': { $in: [0, null] } },
        { grandTotals: { $exists: false } }
      ]
    }).toArray();

    console.log(`\n📊 Found ${collectionsToFix.length} collections to check\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ No collections found');
      await mongoose.disconnect();
      return;
    }

    let fixedCount = 0;
    let alreadyFixedCount = 0;

    for (const collection of collectionsToFix) {
      try {
        // Extract values from V2 structures
        const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
        const picklistCheque = collection.picklistCollection?.chequeCollection?.totalChequeReceived || 
                              collection.picklistCollection?.chequeAmount || 0;
        const picklistCredit = collection.picklistCollection?.creditCollection?.totalCreditGiven || 
                              collection.picklistCollection?.creditAmount || 0;
        const picklistBillCancel = collection.picklistCollection?.totalBillCancelAmount || 0;

        const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;
        const counterCheque = collection.counterSalesCollection?.totalChequeCollected || 0;
        const counterCredit = collection.counterSalesCollection?.totalCreditGiven || 0;
        const counterBillCancel = collection.counterSalesCollection?.totalBillCancelAmount || 0;

        const creditReceivedCash = collection.commonCollection?.creditReceivedCash || collection.creditReceivedCash || 0;
        const creditReceivedCheque = collection.commonCollection?.creditReceivedCheque || collection.creditReceivedCheque || 0;
        const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || collection.bounceReceivedCash || 0;
        const bounceReceivedCheque = collection.commonCollection?.bounceReceivedCheque || collection.bounceReceivedCheque || 0;
        const dailyExpense = collection.commonCollection?.totalExpenseAmount || collection.commonCollection?.dailyExpenseAmount || 0;

        // Calculate totals
        const totalCashCollected = picklistCash + counterCash;
        const totalChequeCollected = picklistCheque + counterCheque;
        const totalCreditGiven = picklistCredit + counterCredit;
        const totalBillCancelAmount = picklistBillCancel + counterBillCancel;
        const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
        const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
        const totalCollected = totalCashCollected + totalChequeCollected + totalCreditReceived + totalBounceReceived;

        // Check if already has data
        if (totalCashCollected === 0 && totalChequeCollected === 0 && totalCreditGiven === 0) {
          alreadyFixedCount++;
          continue;
        }

        // Update collection
        const updateData = {
          '$set': {
            totalCashCollected: totalCashCollected || collection.totalCashCollected || 0,
            totalCash: totalCashCollected || collection.totalCash || 0,
            totalChequeReceived: totalChequeCollected || collection.totalChequeReceived || 0,
            totalCreditGiven: totalCreditGiven || collection.totalCreditGiven || 0,
            grandTotals: {
              totalCashCollected: totalCashCollected,
              totalChequeCollected: totalChequeCollected,
              totalCreditGiven: totalCreditGiven,
              totalBillCancelAmount: totalBillCancelAmount,
              totalCreditReceived: totalCreditReceived,
              totalBounceReceived: totalBounceReceived,
              totalDailyExpense: dailyExpense,
              totalCollected: totalCollected,
              expectedCollection: collection.expectedCollection || 0
            }
          }
        };

        // Save to database
        const result = await CashCollections.updateOne(
          { _id: collection._id },
          updateData.$set
        );

        if (result.modifiedCount > 0) {
          console.log(`✅ Fixed collection ${collection._id}`);
          console.log(`   Cash: ₹${totalCashCollected.toLocaleString('en-IN')}`);
          console.log(`   Cheque: ₹${totalChequeCollected.toLocaleString('en-IN')}`);
          console.log(`   Credit: ₹${totalCreditGiven.toLocaleString('en-IN')}`);
          console.log(`   Total: ₹${totalCollected.toLocaleString('en-IN')}\n`);
          fixedCount++;
        }
      } catch (err) {
        console.error(`❌ Error fixing collection:`, err.message);
      }
    }

    console.log(`\n📊 SUMMARY`);
    console.log(`✅ Fixed: ${fixedCount}`);
    console.log(`⏭️  Skip: ${alreadyFixedCount}`);
    console.log(`📦 Total checked: ${collectionsToFix.length}`);

    await mongoose.disconnect();
    console.log('\n✅ Fix script completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  }
}

// Run the fix
fixSettlementValues().catch(err => {
  console.error('Script failed:', err);
  process.exit(1);
});
