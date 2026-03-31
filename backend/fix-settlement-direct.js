/**
 * SETTLEMENT VALUES FIX - Direct MongoDB Query
 * This script directly queries and updates collections without ES6 imports
 */

const mongoose = require('mongoose');
const path = require('path');

// Load environment variables
require('dotenv').config();

async function fixSettlementValues() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
    console.log('Connecting to:', mongoUri);
    
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000
    });
    console.log('✅ Connected to MongoDB');

    // Get collections
    const db = mongoose.connection.db;
    const CashCollections = db.collection('cashcollections');

    // Find collections with zero grand totals
    const query = {
      $or: [
        { 'grandTotals.totalCashCollected': { $in: [0, null, undefined] } },
        { 'totalCashCollected': { $in: [0, null, undefined] } },
        { grandTotals: { $exists: false } }
      ],
      $and: [
        {
          $or: [
            { 'picklistCollection.cashCollection.totalCash': { $gt: 0 } },
            { 'counterSalesCollection.totalCashCollected': { $gt: 0 } },
            { 'commonCollection.combinedCashTotal': { $gt: 0 } }
          ]
        }
      ]
    };

    const collectionsToFix = await CashCollections.find(query).toArray();
    console.log(`\n📊 Found ${collectionsToFix.length} collections to fix\n`);

    if (collectionsToFix.length === 0) {
      console.log('✅ No collections need fixing');
      await mongoose.disconnect();
      return;
    }

    let fixedCount = 0;

    for (const collection of collectionsToFix) {
      try {
        // Extract values from V2 structures
        const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
        const picklistCheque = collection.picklistCollection?.chequeCollection?.totalChequeReceived || 
                              collection.picklistCollection?.chequeAmount || 0;
        const picklistCredit = collection.picklistCollection?.creditCollection?.totalCreditGiven || 
                              collection.picklistCollection?.creditAmount || 0;

        const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;
        const counterCheque = collection.counterSalesCollection?.totalChequeCollected || 0;
        const counterCredit = collection.counterSalesCollection?.totalCreditGiven || 0;

        const creditReceivedCash = collection.commonCollection?.creditReceivedCash || 0;
        const creditReceivedCheque = collection.commonCollection?.creditReceivedCheque || 0;
        const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || 0;
        const bounceReceivedCheque = collection.commonCollection?.bounceReceivedCheque || 0;
        const dailyExpense = collection.commonCollection?.totalExpenseAmount || collection.commonCollection?.dailyExpenseAmount || 0;

        // Calculate totals
        const totalCashCollected = picklistCash + counterCash;
        const totalChequeCollected = picklistCheque + counterCheque;
        const totalCreditGiven = picklistCredit + counterCredit;
        const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
        const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
        const totalCollected = totalCashCollected + totalChequeCollected + totalCreditReceived + totalBounceReceived;

        // Update collection
        const updateData = {
          totalCashCollected: totalCashCollected,
          totalCash: totalCashCollected,
          totalChequeReceived: totalChequeCollected,
          totalCreditGiven: totalCreditGiven,
          grandTotals: {
            totalCashCollected: totalCashCollected,
            totalChequeCollected: totalChequeCollected,
            totalCreditGiven: totalCreditGiven,
            totalCreditReceived: totalCreditReceived,
            totalBounceReceived: totalBounceReceived,
            totalDailyExpense: dailyExpense,
            totalCollected: totalCollected
          }
        };

        // Save to database
        await CashCollections.updateOne(
          { _id: collection._id },
          { $set: updateData }
        );

        console.log(`✅ Fixed collection ${collection._id}`);
        console.log(`   Cash: ₹${totalCashCollected.toLocaleString()}`);
        console.log(`   Cheque: ₹${totalChequeCollected.toLocaleString()}`);
        console.log(`   Credit: ₹${totalCreditGiven.toLocaleString()}`);
        console.log(`   Total: ₹${totalCollected.toLocaleString()}\n`);

        fixedCount++;
      } catch (err) {
        console.error(`❌ Error fixing collection:`, err.message);
      }
    }

    console.log(`\n✅ Fixed ${fixedCount} collections`);
    await mongoose.disconnect();
    console.log('✅ Fix script completed');
  } catch (error) {
    console.error('Fatal error:', error.message);
    process.exit(1);
  }
}

// Run the fix
fixSettlementValues().catch(err => {
  console.error('Script failed:', err);
  process.exit(1);
});
