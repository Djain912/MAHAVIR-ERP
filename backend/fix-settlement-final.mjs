/**
 * SETTLEMENT VALUES FIX - Corrected MongoDB Query (ES Module)
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixSettlementValues() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
    console.log('🔌 Connecting...');
    
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('✅ Connected\n');

    // Get collections
    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find collections with zero or missing grand totals
    const collectionsToFix = await CashCollections.find({
      $or: [
        { 'grandTotals.totalCashCollected': { $in: [0, null] } },
        { 'totalCashCollected': { $in: [0, null] } },
        { grandTotals: { $exists: false } }
      ]
    }).toArray();

    console.log(`📊 Found ${collectionsToFix.length} collections\n`);

    let fixedCount = 0;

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

        const creditCash = collection.creditReceivedCash || collection.commonCollection?.creditReceivedCash || 0;
        const creditCheque = collection.creditReceivedCheque || collection.commonCollection?.creditReceivedCheque || 0;
        const bounceCash = collection.bounceReceivedCash || collection.commonCollection?.bounceReceivedCash || 0;
        const bounceCheque = collection.bounceReceivedCheque || collection.commonCollection?.bounceReceivedCheque || 0;
        const daily = collection.dailyExpenseAmount || collection.commonCollection?.dailyExpenseAmount || 0;

        // Calculate totals
        const totalCash = picklistCash + counterCash;
        const totalCheque = picklistCheque + counterCheque;
        const totalCredit = picklistCredit + counterCredit;
        const totalBillCancel = picklistBillCancel + counterBillCancel;
        const totalCreditReceived = creditCash + creditCheque;
        const totalBounceReceived = bounceCash + bounceCheque;
        const totalCollected = totalCash + totalCheque + totalCreditReceived + totalBounceReceived;

        // Skip if no actual data
        if (totalCash === 0 && totalCheque === 0 && totalCredit === 0) {
          continue;
        }

        // Update with $set operator
        const result = await CashCollections.updateOne(
          { _id: collection._id },
          {
            $set: {
              totalCashCollected: totalCash,
              totalCash: totalCash,
              totalChequeReceived: totalCheque,
              totalCreditGiven: totalCredit,
              grandTotals: {
                totalCashCollected: totalCash,
                totalChequeCollected: totalCheque,
                totalCreditGiven: totalCredit,
                totalBillCancelAmount: totalBillCancel,
                totalCreditReceived: totalCreditReceived,
                totalBounceReceived: totalBounceReceived,
                totalDailyExpense: daily,
                totalCollected: totalCollected
              }
            }
          }
        );

        if (result.modifiedCount > 0) {
          console.log(`✅ Collection ${collection._id}`);
          console.log(`   💰 Cash: ₹${totalCash.toLocaleString()}`);
          console.log(`   📄 Cheque: ₹${totalCheque.toLocaleString()}`);
          console.log(`   💳 Credit: ₹${totalCredit.toLocaleString()}`);
          console.log(`   📊 Total: ₹${totalCollected.toLocaleString()}\n`);
          fixedCount++;
        }
      } catch (err) {
        console.error(`❌ Error:`, err.message);
      }
    }

    console.log(`\n========================================`);
    console.log(`✅ Successfully fixed: ${fixedCount} collections`);
    console.log(`========================================\n`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Fatal:', error.message);
    process.exit(1);
  }
}

fixSettlementValues();
