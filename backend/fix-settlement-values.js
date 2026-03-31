/**
 * COLLECTION SETTLEMENT GRAND TOTALS FIX
 * 
 * Issue: Collections showing ₹0 for all top-level values (TOTAL, CASH, CHEQUE, CREDIT)
 * even though the data exists in V2 structures (picklistCollection, counterSalesCollection, etc.)
 * 
 * Solution: Recalculate grandTotals and root-level fields from V2 structures
 * 
 * Usage: node fix-settlement-values.js
 */

import mongoose from 'mongoose';
import CashCollection from './src/models/CashCollection.js';
import dotenv from 'dotenv';

dotenv.config();

async function fixSettlementValues() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp');
    console.log('✅ Connected to MongoDB');

    // Find all collections that have zero or missing grand totals but have V2 structures
    const collectionsToFix = await CashCollection.find({
      $or: [
        { $expr: { $eq: [{ $ifNull: ['$grandTotals.totalCashCollected', 0] }, 0] } },
        { $expr: { $eq: [{ $ifNull: ['$totalCashCollected', 0] }, 0] } },
        { grandTotals: { $exists: false } },
        { totalCashCollected: { $exists: false } }
      ],
      $or: [
        { 'picklistCollection.cashCollection.totalCash': { $exists: true, $gt: 0 } },
        { 'counterSalesCollection.totalCashCollected': { $exists: true, $gt: 0 } },
        { 'commonCollection.combinedCashTotal': { $exists: true, $gt: 0 } },
        { 'commonCollection.creditReceivedCash': { $exists: true, $gt: 0 } },
        { 'commonCollection.bounceReceivedCash': { $exists: true, $gt: 0 } }
      ]
    }).lean();

    console.log(`\n📊 Found ${collectionsToFix.length} collections to fix\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ No collections need fixing');
      await mongoose.disconnect();
      return;
    }

    let fixedCount = 0;
    let errorCount = 0;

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

        const creditReceivedCash = collection.commonCollection?.creditReceivedCash || 0;
        const creditReceivedCheque = collection.commonCollection?.creditReceivedCheque || 0;
        const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || 0;
        const bounceReceivedCheque = collection.commonCollection?.bounceReceivedCheque || 0;
        const combinedCashTotal = collection.commonCollection?.combinedCashTotal || 0;
        const dailyExpense = collection.commonCollection?.totalExpenseAmount || 
                            collection.commonCollection?.dailyExpenseAmount || 0;

        // Calculate totals
        const totalCashCollected = picklistCash + counterCash;
        const totalChequeCollected = picklistCheque + counterCheque;
        const totalCreditGiven = picklistCredit + counterCredit;
        const totalBillCancelAmount = picklistBillCancel + counterBillCancel;
        const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
        const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
        const totalCollected = totalCashCollected + totalChequeCollected + totalCreditReceived + totalBounceReceived;

        // Calculate expected collection
        let expectedCollection = collection.expectedCollection || 0;
        if (!expectedCollection && collection.driverLoadId) {
          expectedCollection = collection.driverLoadId.totalExpectedCollection || 0;
        }

        // Calculate diff
        const totalAccountedFor = totalCashCollected + totalChequeCollected + totalCreditGiven + 
                                 totalBillCancelAmount + dailyExpense;
        const diffAmount = expectedCollection - totalAccountedFor;

        // Update collection with calculated values
        const updateData = {
          totalCashCollected: totalCashCollected || collection.totalCashCollected || 0,
          totalCash: totalCashCollected || collection.totalCash || 0,
          totalChequeReceived: totalChequeCollected || collection.totalChequeReceived || 0,
          totalCreditGiven: totalCreditGiven || collection.totalCreditGiven || 0,
          totalBillCancelAmount: totalBillCancelAmount || 0,
          grandTotals: {
            totalCashCollected: totalCashCollected,
            totalChequeCollected: totalChequeCollected,
            totalCreditGiven: totalCreditGiven,
            totalBillCancelAmount: totalBillCancelAmount,
            totalCreditReceived: totalCreditReceived,
            totalBounceReceived: totalBounceReceived,
            totalDailyExpense: dailyExpense,
            totalCollected: totalCollected,
            diffAmount: diffAmount,
            expectedCollection: expectedCollection,
            totalAccountedFor: totalAccountedFor
          }
        };

        // Save to database
        await CashCollection.findByIdAndUpdate(collection._id, updateData, { new: true });

        console.log(`✅ Fixed collection ${collection._id}`);
        console.log(`   Driver: ${collection.driverId?.name || 'N/A'}`);
        console.log(`   Cash: ₹${totalCashCollected}`);
        console.log(`   Cheque: ₹${totalChequeCollected}`);
        console.log(`   Credit: ₹${totalCreditGiven}`);
        console.log(`   Total: ₹${totalCollected}\n`);

        fixedCount++;
      } catch (err) {
        console.error(`❌ Error fixing collection ${collection._id}:`, err.message);
        errorCount++;
      }
    }

    console.log(`\n📊 SUMMARY`);
    console.log(`✅ Fixed: ${fixedCount}`);
    console.log(`❌ Errors: ${errorCount}`);
    console.log(`⏭️  Total: ${fixedCount + errorCount}`);

    await mongoose.disconnect();
    console.log('\n✅ Fix script completed');
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

// Run the fix
fixSettlementValues();
