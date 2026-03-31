import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './backend/src/models/CashCollection.js';

async function deleteBillCancelEntry() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Find collection for driver named "Musa"
    console.log('\n🔍 Searching for collection with driver "Musa"...');
    const collection = await CashCollection.findOne({
      $or: [
        { 'driverId.name': 'Musa' },
        { driverName: 'Musa' }
      ]
    }).populate('driverId');

    if (!collection) {
      console.log('❌ No collection found for driver "Musa"');
      console.log('\nSearching for all collections with bill cancel items...');
      const allCollections = await CashCollection.find({
        'billCancelItems': { $exists: true, $ne: [] }
      }).limit(5);
      
      if (allCollections.length > 0) {
        console.log(`Found ${allCollections.length} collections with bill cancel items:`);
        allCollections.forEach((col, idx) => {
          console.log(`\n${idx + 1}. Collection ID: ${col._id}`);
          console.log(`   Driver: ${col.driverId?.name || col.driverName || 'Unknown'}`);
          console.log(`   Bill Cancel Items: ${col.billCancelItems?.length || 0}`);
          if (col.billCancelItems?.length > 0) {
            col.billCancelItems.forEach((item, i) => {
              console.log(`     ${i + 1}. ${item.productName || 'Unknown'}: ${item.quantity} x ₹${item.price || 0} = ₹${item.total || 0}`);
            });
          }
        });
      }
      process.exit(0);
    }

    console.log(`✅ Found collection for ${collection.driverId?.name || 'driver'}`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);

    // Check bill cancel items
    console.log('\n📋 Current Bill Cancel Items:');
    
    const allBillCancelItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || []),
      ...(collection.billCancelItems || [])
    ];

    if (allBillCancelItems.length === 0) {
      console.log('❌ No bill cancel items found');
      process.exit(0);
    }

    allBillCancelItems.forEach((item, idx) => {
      const totalAmount = item.total || (item.quantity * (item.price || 0));
      console.log(`${idx + 1}. ${item.productName || 'Unknown Product'}`);
      console.log(`   Qty: ${item.quantity} | Price: ₹${item.price || 0} | Total: ₹${totalAmount}`);
    });

    // Find and delete the Crate entry with -30 quantity and ₹200 price
    console.log('\n🎯 Looking for Crate entry with qty -30 and price ₹200...');
    
    let found = false;
    let deletionResult = {};

    // Check picklistCollection
    if (collection.picklistCollection?.billCancelItems?.length > 0) {
      const crateIndex = collection.picklistCollection.billCancelItems.findIndex(
        item => item.productName === 'Crate' && item.quantity === -30 && item.price === 200
      );
      if (crateIndex >= 0) {
        console.log('✅ Found Crate entry in picklistCollection.billCancelItems');
        collection.picklistCollection.billCancelItems.splice(crateIndex, 1);
        found = true;
        deletionResult.location = 'picklistCollection.billCancelItems';
        deletionResult.amount = 6000;
      }
    }

    // Check counterSalesCollection
    if (!found && collection.counterSalesCollection?.billCancelItems?.length > 0) {
      const crateIndex = collection.counterSalesCollection.billCancelItems.findIndex(
        item => item.productName === 'Crate' && item.quantity === -30 && item.price === 200
      );
      if (crateIndex >= 0) {
        console.log('✅ Found Crate entry in counterSalesCollection.billCancelItems');
        collection.counterSalesCollection.billCancelItems.splice(crateIndex, 1);
        found = true;
        deletionResult.location = 'counterSalesCollection.billCancelItems';
        deletionResult.amount = 6000;
      }
    }

    // Check legacy billCancelItems
    if (!found && collection.billCancelItems?.length > 0) {
      const crateIndex = collection.billCancelItems.findIndex(
        item => item.productName === 'Crate' && item.quantity === -30 && item.price === 200
      );
      if (crateIndex >= 0) {
        console.log('✅ Found Crate entry in billCancelItems');
        collection.billCancelItems.splice(crateIndex, 1);
        found = true;
        deletionResult.location = 'billCancelItems';
        deletionResult.amount = 6000;
      }
    }

    if (!found) {
      console.log('❌ Crate entry with qty -30 and price ₹200 not found');
      console.log('\n📍 Available entries to delete:');
      allBillCancelItems.forEach((item, idx) => {
        console.log(`${idx + 1}. productName: "${item.productName}", quantity: ${item.quantity}, price: ${item.price}`);
      });
      process.exit(0);
    }

    // Update totalBillCancelAmount
    const newTotal = allBillCancelItems.reduce((sum, item) => sum + (item.total || (item.quantity * (item.price || 0))), 0);
    collection.totalBillCancelAmount = newTotal;

    console.log(`\n💾 Saving changes...`);
    console.log(`   Location deleted from: ${deletionResult.location}`);
    console.log(`   Amount removed: ₹${deletionResult.amount}`);
    console.log(`   New total bill cancel amount: ₹${newTotal}`);

    await collection.save();
    console.log('✅ Changes saved successfully');

    // Verify deletion
    console.log('\n📋 Updated Bill Cancel Items:');
    const updatedItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || []),
      ...(collection.billCancelItems || [])
    ];
    
    if (updatedItems.length === 0) {
      console.log('✅ All bill cancel items removed');
    } else {
      updatedItems.forEach((item, idx) => {
        const totalAmount = item.total || (item.quantity * (item.price || 0));
        console.log(`${idx + 1}. ${item.productName || 'Unknown'}: ${item.quantity} x ₹${item.price || 0} = ₹${totalAmount}`);
      });
    }

    console.log('\n✅ Deletion complete!');
    console.log(`📊 Variance should now reduce from ₹6,005.73 to approximately ₹5.73`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

deleteBillCancelEntry();
