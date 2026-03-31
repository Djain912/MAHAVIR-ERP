import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './src/models/CashCollection.js';

async function restoreOneBillCancelEntry() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Find the collection we just modified
    console.log('\n🔍 Finding the collection...');
    const collection = await CashCollection.findById('69b166ce80b84d72fe362507');

    if (!collection) {
      console.log('❌ Collection not found');
      process.exit(0);
    }

    console.log(`✅ Found collection`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);

    console.log('\n📋 Current Bill Cancel Amount: ₹' + (collection.totalBillCancelAmount || 0));

    // Restore one Crate entry
    console.log('\n🔄 Restoring one Crate entry (qty: -30, price: ₹200)...');
    
    if (!collection.picklistCollection.billCancelItems) {
      collection.picklistCollection.billCancelItems = [];
    }

    collection.picklistCollection.billCancelItems.push({
      productId: 'crate',
      productName: 'Crate',
      quantity: -30,
      price: 200,
      total: 6000,
      orderNumber: null
    });

    collection.totalBillCancelAmount = 6000;

    console.log('💾 Saving changes...');
    await collection.save();
    console.log('✅ Changes saved successfully');

    console.log('\n📋 Updated Bill Cancel Items:');
    const allItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || []),
      ...(collection.billCancelItems || [])
    ];

    allItems.forEach((item, idx) => {
      const totalAmount = item.total || (item.quantity * (item.price || 0));
      console.log(`${idx + 1}. ${item.productName}: Qty ${item.quantity} x ₹${item.price || 0} = ₹${totalAmount}`);
    });

    console.log('\n✨ SUCCESS!');
    console.log(`📊 One Crate entry (₹6,000) has been restored`);
    console.log(`📊 Bill Cancel Total: ₹${collection.totalBillCancelAmount}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

restoreOneBillCancelEntry();
