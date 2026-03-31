import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './src/models/CashCollection.js';

async function zeroBillCancelAmount() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Find the collection
    console.log('\n🔍 Finding the collection...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');

    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(0);
    }

    console.log(`✅ Found collection`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);
    console.log(`   Current Bill Cancel Amount: ₹${collection.totalBillCancelAmount || 0}`);

    // Set bill cancel amount to zero
    console.log('\n🎯 Setting Bill Cancel Amount to ₹0...');
    
    // Clear all bill cancel items arrays
    if (collection.picklistCollection) {
      collection.picklistCollection.billCancelItems = [];
    }
    if (collection.counterSalesCollection) {
      collection.counterSalesCollection.billCancelItems = [];
    }
    collection.billCancelItems = [];
    collection.totalBillCancelAmount = 0;

    console.log('💾 Saving changes...');
    await collection.save();
    console.log('✅ Changes saved successfully');

    console.log('\n✨ SUCCESS!');
    console.log(`📊 Bill Cancel Amount: ₹0`);
    console.log(`📊 All bill cancel items cleared`);
    console.log(`📊 Variance will now be: ~₹5.73`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.errors) {
      console.error('Validation errors:', error.errors);
    }
    process.exit(1);
  }
}

zeroBillCancelAmount();
