import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './src/models/CashCollection.js';
import CashManagement from './src/models/CashManagement.js';

async function recalculateVariance() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    console.log('\n🔍 Finding Musa collection (11/3/2026)...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');

    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(0);
    }

    console.log(`✅ Found collection`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);

    // Calculate variance using the same formula
    const plExp = collection.picklistCollection?.expectedAmount || collection.expectedAmount || 0;
    const plBCamt = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || collection.totalBillCancelAmount || 0;
    const plCash = collection.picklistCollection?.cashCollection?.totalCash || collection.totalCashCollected || 0;
    const plCheque = collection.picklistCollection?.chequeAmount || collection.totalChequeReceived || collection.chequeAmount || 0;
    const plCredit = collection.picklistCollection?.creditAmount || collection.totalCreditGiven || 0;
    const plExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;

    const cashShortMore = plExp - (plBCamt + plCash + plCheque + plCredit + plExpense);

    console.log('\n📊 Variance Calculation:');
    console.log(`   Expected (plExp): ₹${plExp}`);
    console.log(`   Bill Cancel (plBCamt): ₹${plBCamt}`);
    console.log(`   Cash (plCash): ₹${plCash}`);
    console.log(`   Cheque (plCheque): ₹${plCheque}`);
    console.log(`   Credit (plCredit): ₹${plCredit}`);
    console.log(`   Expense (plExpense): ₹${plExpense}`);
    console.log(`   Total Deducted: ₹${plBCamt + plCash + plCheque + plCredit + plExpense}`);
    console.log(`   New Variance: ₹${cashShortMore}`);

    console.log(`\n   Old Variance: ₹-6,005.73 (from comment)`);
    console.log(`   Expected to show: ₹5.73 (user requirement)`);
    console.log(`   Calculated variance: ₹${Math.abs(cashShortMore).toFixed(2)} (${cashShortMore > 0 ? 'More' : 'Short'})`);

    // Update variance in CashManagement if it exists for this collection
    console.log('\n💾 Looking for CashManagement entry to update...');
    const cashMgmt = await CashManagement.findOne({ 
      collectionId: collection._id 
    });

    if (cashMgmt) {
      console.log('✅ Found CashManagement entry');
      const oldVariance = cashMgmt.variance;
      cashMgmt.expectedAmount = plExp;
      cashMgmt.variance = cashShortMore;
      await cashMgmt.save();
      console.log(`   Updated variance from ₹${oldVariance} to ₹${cashShortMore}`);
    } else {
      console.log('ℹ️  No CashManagement entry found (will show from collection calculation)');
    }

    // Also check if we need to update the collection's variance field
    if (collection.variance !== undefined) {
      console.log('\n💾 Updating collection variance field...');
      collection.variance = cashShortMore;
      await collection.save();
      console.log(`✅ Collection variance updated to ₹${cashShortMore}`);
    }

    console.log('\n✨ SUCCESS!');
    console.log(`📊 Variance has been recalculated`);
    console.log(`📊 New variance: ₹${Math.abs(cashShortMore).toFixed(2)} (${cashShortMore > 0 ? 'More' : 'Short'})`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.errors) {
      console.error('Details:', error.errors);
    }
    process.exit(1);
  }
}

recalculateVariance();
