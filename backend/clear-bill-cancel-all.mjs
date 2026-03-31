import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Import models
import CashCollection from './src/models/CashCollection.js';

async function clearBillCancelCompletely() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected\n');

    // First, let's see what's in the collection
    console.log('🔍 Fetching collection data...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');
    
    console.log('Current state:');
    console.log(`  billCancelItems: ${JSON.stringify(collection.billCancelItems)}`);
    console.log(`  totalBillCancelAmount: ${collection.totalBillCancelAmount}`);
    console.log(`  picklistCollection.billCancelItems: ${JSON.stringify(collection.picklistCollection?.billCancelItems)}`);
    console.log(`  picklistCollection.totalBillCancelAmount: ${collection.picklistCollection?.totalBillCancelAmount}`);
    console.log(`  counterSalesCollection.billCancelItems: ${JSON.stringify(collection.counterSalesCollection?.billCancelItems)}`);
    console.log(`  Variance: ${collection.variance}\n`);

    console.log('🎯 Clearing ALL bill cancel fields...\n');

    // Clear all bill cancel arrays and amounts
    collection.billCancelItems = [];
    collection.totalBillCancelAmount = 0;
    
    if (collection.picklistCollection) {
      collection.picklistCollection.billCancelItems = [];
      collection.picklistCollection.totalBillCancelAmount = 0;
      collection.picklistCollection.billCancelAmount = 0;
    }
    
    if (collection.counterSalesCollection) {
      collection.counterSalesCollection.billCancelItems = [];
      collection.counterSalesCollection.totalBillCancelAmount = 0;
      collection.counterSalesCollection.billCancelAmount = 0;
    }

    // Fix variance
    collection.variance = -5.73;

    console.log('💾 Saving changes...');
    await collection.save();
    
    console.log('\n✅ All Bill Cancel fields cleared!\n');
    console.log('Updated state:');
    console.log(`  billCancelItems: ${JSON.stringify(collection.billCancelItems)}`);
    console.log(`  totalBillCancelAmount: ${collection.totalBillCancelAmount}`);
    console.log(`  picklistCollection.totalBillCancelAmount: ${collection.picklistCollection?.totalBillCancelAmount}`);
    console.log(`  counterSalesCollection.totalBillCancelAmount: ${collection.counterSalesCollection?.totalBillCancelAmount}`);
    console.log(`  Variance: ${collection.variance}`);

    console.log('\n✨ SUCCESS! Bill Cancel is now ₹0');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

clearBillCancelCompletely();
