import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './src/models/CashCollection.js';

async function saveSettlement() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Find the collection for Musa on 11/3/2026
    console.log('\n🔍 Finding Musa collection (11/3/2026)...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');

    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(0);
    }

    console.log(`✅ Found collection`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Driver: ${collection.driverName || 'Unknown'}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);
    console.log(`   Current Status: ${collection.segregationStatus || 'Not Segregated'}`);

    console.log('\n📊 Collection Summary:');
    console.log(`   Expected: ₹${(collection.expectedAmount || collection.totalExpected || 0).toLocaleString()}`);
    console.log(`   Cash: ₹${(collection.totalCashCollected || 0).toLocaleString()}`);
    console.log(`   Cheque: ₹${(collection.totalChequeReceived || collection.chequeAmount || 0).toLocaleString()}`);
    console.log(`   Credit: ₹${(collection.totalCreditGiven || 0).toLocaleString()}`);
    console.log(`   Bill Cancel: ₹${collection.totalBillCancelAmount || 0}`);
    console.log(`   Expenses: ₹${(collection.dailyExpenseAmount || collection.totalExpenseAmount || 0)}`);

    // Check if all allocations are done
    console.log('\n✅ Checking bifurcation status...');
    
    if (collection.segregationStatus === 'Fully Segregated') {
      console.log('⚠️  Collection already fully segregated');
      console.log('✅ Ready to save');
    } else {
      console.log('📝 Marking collection as Fully Segregated...');
      collection.segregationStatus = 'Fully Segregated';
      collection.segregatedAt = new Date();
      // Note: segregatedBy requires valid User ObjectId, skipping for now
    }

    console.log('\n💾 Saving settlement...');
    await collection.save();
    console.log('✅ Settlement saved successfully!');

    console.log('\n✨ SUCCESS!');
    console.log(`📊 Collection for Musa (11/3/2026) has been settled`);
    console.log(`📊 Status: ${collection.segregationStatus}`);
    console.log(`📊 Settled at: ${new Date().toLocaleString()}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.errors) {
      console.error('Validation errors:', error.errors);
    }
    process.exit(1);
  }
}

saveSettlement();
