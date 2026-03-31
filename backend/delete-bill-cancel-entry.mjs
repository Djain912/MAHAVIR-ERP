import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Import models
import CashCollection from './src/models/CashCollection.js';

async function deleteBillCancelEntry() {
  try {
    // Connect to MongoDB
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('📦 Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to MongoDB');

    // Search for Crate bill cancel entry with -30 quantity and ₹200 price
    console.log('\n🔍 Searching for Crate entry (qty: -30, price: ₹200)...');
    const crateCollections = await CashCollection.find({
      $or: [
        { 'picklistCollection.billCancelItems': { $elemMatch: { productName: 'Crate', quantity: -30, price: 200 } } },
        { 'counterSalesCollection.billCancelItems': { $elemMatch: { productName: 'Crate', quantity: -30, price: 200 } } },
        { 'billCancelItems': { $elemMatch: { productName: 'Crate', quantity: -30, price: 200 } } }
      ]
    });

    if (crateCollections.length === 0) {
      console.log('❌ No Crate entry found with qty: -30, price: ₹200');
      
      console.log('\n🔍 Searching for any collection with Crate in bill cancel items...');
      const anyCreatCollection = await CashCollection.findOne({
        $or: [
          { 'picklistCollection.billCancelItems.productName': 'Crate' },
          { 'counterSalesCollection.billCancelItems.productName': 'Crate' },
          { 'billCancelItems.productName': 'Crate' }
        ]
      }).populate('driverId');

      if (anyCreatCollection) {
        console.log(`Found collection with Crate:`);
        console.log(`  Collection ID: ${anyCreatCollection._id}`);
        const allItems = [
          ...(anyCreatCollection.picklistCollection?.billCancelItems || []).map(item => ({ ...item, location: 'picklist' })),
          ...(anyCreatCollection.counterSalesCollection?.billCancelItems || []).map(item => ({ ...item, location: 'counterSales' })),
          ...(anyCreatCollection.billCancelItems || []).map(item => ({ ...item, location: 'legacy' }))
        ];
        const crateItems = allItems.filter(i => i.productName === 'Crate');
        console.log(`  Crate items:`);
        crateItems.forEach((item, i) => {
          console.log(`    ${i + 1}. Qty: ${item.quantity}, Price: ₹${item.price || 0}, Total: ₹${item.total || 0} (${item.location})`);
        });
      }
      process.exit(0);
    }

    const collection = crateCollections[0];
    console.log(`✅ Found collection!`);
    console.log(`   Collection ID: ${collection._id}`);
    console.log(`   Driver: ${collection.driverId?.name || collection.driverName || 'Unknown'}`);
    console.log(`   Date: ${new Date(collection.collectionDate || collection.date).toLocaleDateString()}`);

    console.log('\n📋 Current Bill Cancel Items:');
    const allBillCancelItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || []),
      ...(collection.billCancelItems || [])
    ];

    allBillCancelItems.forEach((item, idx) => {
      const totalAmount = item.total || (item.quantity * (item.price || 0));
      console.log(`${idx + 1}. ${item.productName}: Qty ${item.quantity} x ₹${item.price || 0} = ₹${totalAmount}`);
    });

    // Find and delete the Crate entry
    console.log('\n🎯 Deleting Crate entry(ies) (qty: -30, price: ₹200)...');
    
    let deleted = 0;
    let deletionResult = {};

    // Check picklistCollection - delete ALL matching Crate entries
    if (collection.picklistCollection?.billCancelItems?.length > 0) {
      const beforeLength = collection.picklistCollection.billCancelItems.length;
      collection.picklistCollection.billCancelItems = collection.picklistCollection.billCancelItems.filter(
        item => !(item.productName === 'Crate' && item.quantity === -30 && item.price === 200)
      );
      const removed = beforeLength - collection.picklistCollection.billCancelItems.length;
      if (removed > 0) {
        console.log(`✅ Deleted ${removed} Crate entry(ies) from picklistCollection.billCancelItems`);
        deleted += removed;
        deletionResult.location = 'picklistCollection.billCancelItems';
        deletionResult.amount = removed * 6000;
      }
    }

    // Check counterSalesCollection - delete ALL matching Crate entries
    if (collection.counterSalesCollection?.billCancelItems?.length > 0) {
      const beforeLength = collection.counterSalesCollection.billCancelItems.length;
      collection.counterSalesCollection.billCancelItems = collection.counterSalesCollection.billCancelItems.filter(
        item => !(item.productName === 'Crate' && item.quantity === -30 && item.price === 200)
      );
      const removed = beforeLength - collection.counterSalesCollection.billCancelItems.length;
      if (removed > 0) {
        console.log(`✅ Deleted ${removed} Crate entry(ies) from counterSalesCollection.billCancelItems`);
        deleted += removed;
        deletionResult.location = 'counterSalesCollection.billCancelItems';
        deletionResult.amount = (deletionResult.amount || 0) + (removed * 6000);
      }
    }

    // Check legacy billCancelItems - delete ALL matching Crate entries
    if (collection.billCancelItems?.length > 0) {
      const beforeLength = collection.billCancelItems.length;
      collection.billCancelItems = collection.billCancelItems.filter(
        item => !(item.productName === 'Crate' && item.quantity === -30 && item.price === 200)
      );
      const removed = beforeLength - collection.billCancelItems.length;
      if (removed > 0) {
        console.log(`✅ Deleted ${removed} Crate entry(ies) from billCancelItems`);
        deleted += removed;
        deletionResult.location = 'billCancelItems';
        deletionResult.amount = (deletionResult.amount || 0) + (removed * 6000);
      }
    }

    if (deleted === 0) {
      console.log('❌ Entry not found - this should not happen');
      process.exit(0);
    }

    // Calculate new totals
    const updatedItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || []),
      ...(collection.billCancelItems || [])
    ];
    const newBillCancelTotal = updatedItems.reduce((sum, item) => sum + (item.total || (item.quantity * (item.price || 0))), 0);
    collection.totalBillCancelAmount = newBillCancelTotal;

    console.log(`\n💾 Saving changes...`);
    console.log(`   Deleted from: ${deletionResult.location}`);
    console.log(`   Number of entries deleted: ${deleted}`);
    console.log(`   Total amount removed: ₹${deletionResult.amount}`);
    console.log(`   New bill cancel total: ₹${newBillCancelTotal}`);

    await collection.save();
    console.log('✅ Changes saved successfully');

    console.log('\n📋 Updated Bill Cancel Items:');
    if (updatedItems.length === 0) {
      console.log('✅ All bill cancel items removed!');
    } else {
      updatedItems.forEach((item, idx) => {
        const totalAmount = item.total || (item.quantity * (item.price || 0));
        console.log(`${idx + 1}. ${item.productName}: Qty ${item.quantity} x ₹${item.price || 0} = ₹${totalAmount}`);
      });
    }

    console.log('\n✨ SUCCESS!');
    console.log(`📊 ₹${deletionResult.amount} has been removed from the bill cancel total`);
    console.log(`📊 Variance should now reduce from ₹6,005.73 to approximately ₹5.73`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

deleteBillCancelEntry();
