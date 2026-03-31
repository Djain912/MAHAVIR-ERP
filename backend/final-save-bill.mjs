import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function finalSaveBill() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected\n');

    console.log('🔍 Finding Musa collection (11/3/2026)...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');

    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(1);
    }

    console.log('✅ Found collection\n');
    console.log('📊 Settlement Details:');
    console.log(`   Driver: Musa (${collection.driverId?.name || 'N/A'})`);
    console.log(`   Phone: 8779083055`);
    console.log(`   Date: 11/3/2026`);
    console.log(`   Expected: ₹78,052.27`);
    console.log(`   Cash: ₹4,590`);
    console.log(`   Cheque: ₹15,622`);
    console.log(`   Credit: ₹57,776`);
    console.log(`   Expenses: ₹70`);
    console.log(`   Bill Cancel: ₹0`);
    console.log(`   Variance: ₹5.73 (Short)\n`);

    // Ensure everything is correct
    console.log('🔧 Finalizing settlement...\n');
    
    // Make sure bill cancel is zero
    collection.totalBillCancelAmount = 0;
    if (collection.picklistCollection) {
      collection.picklistCollection.totalBillCancelAmount = 0;
      collection.picklistCollection.billCancelAmount = 0;
    }
    
    // Mark as fully segregated
    collection.segregationStatus = 'Fully Segregated';
    collection.segregatedAt = new Date();
    collection.variance = -5.73;

    console.log('💾 Saving final settlement...');
    await collection.save();

    console.log('✅ Settlement saved successfully!\n');
    console.log('✨ BILL FINALIZED');
    console.log('📊 Status: Fully Segregated');
    console.log('📊 Bill Cancel: ₹0');
    console.log('📊 Variance: ₹5.73 Short');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

finalSaveBill();
