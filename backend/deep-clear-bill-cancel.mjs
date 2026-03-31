import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CashCollection from './src/models/CashCollection.js';

async function deepClearBillCancel() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected\n');

    const collectionId = '69b166ce80b84d72fe362507';
    console.log('🔍 Fetching collection with deep scan...');
    
    const collection = await CashCollection.findById(collectionId);
    
    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(1);
    }

    console.log('Current Bill Cancel References Found:');
    console.log(`  1. totalBillCancelAmount: ${collection.totalBillCancelAmount}`);
    console.log(`  2. billCancelItems.length: ${collection.billCancelItems?.length || 0}`);
    console.log(`  3. picklistCollection.totalBillCancelAmount: ${collection.picklistCollection?.totalBillCancelAmount}`);
    console.log(`  4. picklistCollection.billCancelAmount: ${collection.picklistCollection?.billCancelAmount}`);
    console.log(`  5. picklistCollection.billCancelItems.length: ${collection.picklistCollection?.billCancelItems?.length || 0}`);
    console.log(`  6. counterSalesCollection.totalBillCancelAmount: ${collection.counterSalesCollection?.totalBillCancelAmount}`);
    console.log(`  7. counterSalesCollection.billCancelAmount: ${collection.counterSalesCollection?.billCancelAmount}`);
    console.log(`  8. counterSalesCollection.billCancelItems.length: ${collection.counterSalesCollection?.billCancelItems?.length || 0}`);

    console.log('\n🎯 DEEP CLEARING ALL Bill Cancel fields...\n');

    // Use MongoDB update operator to ensure complete clearing
    const result = await CashCollection.updateOne(
      { _id: collectionId },
      {
        $set: {
          totalBillCancelAmount: 0,
          'picklistCollection.totalBillCancelAmount': 0,
          'picklistCollection.billCancelAmount': 0,
          'counterSalesCollection.totalBillCancelAmount': 0,
          'counterSalesCollection.billCancelAmount': 0,
          variance: -5.73
        },
        $unset: {
          billCancelItems: 1,
          'picklistCollection.billCancelItems': 1,
          'counterSalesCollection.billCancelItems': 1
        }
      }
    );

    console.log('✅ Update result:', result);

    // Fetch fresh to verify
    console.log('\n📋 Verifying changes...');
    const updated = await CashCollection.findById(collectionId);

    console.log('After clearing:');
    console.log(`  totalBillCancelAmount: ${updated.totalBillCancelAmount}`);
    console.log(`  picklistCollection.totalBillCancelAmount: ${updated.picklistCollection?.totalBillCancelAmount || 0}`);
    console.log(`  picklistCollection.billCancelAmount: ${updated.picklistCollection?.billCancelAmount || 0}`);
    console.log(`  counterSalesCollection.totalBillCancelAmount: ${updated.counterSalesCollection?.totalBillCancelAmount || 0}`);
    console.log(`  counterSalesCollection.billCancelAmount: ${updated.counterSalesCollection?.billCancelAmount || 0}`);
    console.log(`  variance: ${updated.variance}`);

    console.log('\n✨ SUCCESS! All Bill Cancel fields set to 0');
    console.log('📊 Variance: ₹5.73 (Short)');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

deepClearBillCancel();
