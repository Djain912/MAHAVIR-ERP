/**
 * Test Bill Cancel Stock Update Fix
 * Verifies that bill cancel items properly update floor stock
 */

import mongoose from 'mongoose';
import CashCollection from './src/models/CashCollection.js';
import Product from './src/models/Product.js';

async function testBillCancelStockFix() {
  try {
    // Connect to MongoDB
    await mongoose.connect('mongodb://localhost:27017/erp-mahavir');
    console.log('✅ Connected to MongoDB');

    // Find the most recent cash collection with bill cancellations
    const collection = await CashCollection.findOne({
      $or: [
        { 'billCancelledAllocations.0': { $exists: true } },
        { 'counterSalesCollection.billCancelItems.0': { $exists: true } },
        { 'picklistCollection.billCancelItems.0': { $exists: true } }
      ]
    }).sort({ createdAt: -1 });

    if (!collection) {
      console.log('❌ No collection with bill cancellations found');
      process.exit(0);
    }

    console.log('\n📋 Collection ID:', collection._id);
    console.log('📅 Collection Date:', collection.collectionDate);
    console.log('👤 Driver:', collection.driverId);

    // Check bill cancel data
    console.log('\n🔍 Bill Cancel Data Check:');
    console.log('billCancelledAllocations count:', collection.billCancelledAllocations?.length || 0);
    console.log('counterSalesCollection.billCancelItems count:', collection.counterSalesCollection?.billCancelItems?.length || 0);
    console.log('picklistCollection.billCancelItems count:', collection.picklistCollection?.billCancelItems?.length || 0);

    // Show the actual data
    if (collection.billCancelledAllocations && collection.billCancelledAllocations.length > 0) {
      console.log('\n📦 billCancelledAllocations:');
      collection.billCancelledAllocations.forEach((item, idx) => {
        console.log(`  ${idx + 1}. ${item.productName || 'Unknown'} - Qty: ${item.quantity}, Price: ${item.price}, Total: ${item.total}`);
      });
    }

    if (collection.counterSalesCollection?.billCancelItems && collection.counterSalesCollection.billCancelItems.length > 0) {
      console.log('\n📦 counterSalesCollection.billCancelItems:');
      collection.counterSalesCollection.billCancelItems.forEach((item, idx) => {
        console.log(`  ${idx + 1}. ${item.productName || 'Unknown'} - Qty: ${item.quantity}, Price: ${item.price}, Total: ${item.total}`);
      });
    }

    // Check stock processed flag
    console.log('\n🚩 Flags:');
    console.log('billCancelStockProcessed:', collection.billCancelStockProcessed);
    console.log('crtStockProcessed:', collection.crtStockProcessed);

    // Find CRT product and show current stock
    const crtProduct = await Product.findOne({ code: 'CRT' });
    if (crtProduct) {
      console.log('\n📊 CRT (Empty Bottle) Current Stock:', crtProduct.quantity);
    }

    // Check if there's a Crate product
    const crateProduct = await Product.findOne({ $or: [{ code: 'CRATE' }, { name: /crate/i }] });
    if (crateProduct) {
      console.log('📊 Crate Product:', crateProduct.productCode, '- Stock:', crateProduct.quantity);
    }

    console.log('\n✅ Test completed. Check the logs above.');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
}

testBillCancelStockFix();
