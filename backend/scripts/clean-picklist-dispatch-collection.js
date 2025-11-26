/**
 * Clean Pick List, Driver Dispatch, and Cash Collection Data
 * Removes all records while preserving other data
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import PickListExtracted from '../src/models/PickListExtracted.js';
import DriverDispatch from '../src/models/DriverDispatch.js';
import CashCollection from '../src/models/CashCollection.js';
import RGBTracking from '../src/models/RGBTracking.js';
import StockIn from '../src/models/StockIn.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';

async function cleanData() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('\n✅ Connected to MongoDB\n');
    console.log('🧹 Starting cleanup...\n');
    console.log('=' .repeat(60));

    // Count before deletion
    const pickListCount = await PickListExtracted.countDocuments();
    const dispatchCount = await DriverDispatch.countDocuments();
    const collectionCount = await CashCollection.countDocuments();
    const rgbCount = await RGBTracking.countDocuments();

    console.log('\n📊 Current Data Count:');
    console.log(`   Pick Lists:        ${pickListCount}`);
    console.log(`   Driver Dispatches: ${dispatchCount}`);
    console.log(`   Cash Collections:  ${collectionCount}`);
    console.log(`   RGB Tracking:      ${rgbCount}`);

    // Also count LOAD batches in stock
    const loadBatchCount = await StockIn.countDocuments({ 
      batchNumber: { $regex: '^LOAD-' } 
    });
    console.log(`   LOAD Batches:      ${loadBatchCount}`);

    console.log('\n' + '='.repeat(60));
    console.log('\n⚠️  WARNING: This will delete all the above data!');
    console.log('⚠️  Preserving: Drivers, Products, Stock (except LOAD batches)\n');
    console.log('=' .repeat(60));

    // Delete data
    console.log('\n🗑️  Deleting data...\n');

    // 1. Delete RGB Tracking
    const rgbResult = await RGBTracking.deleteMany({});
    console.log(`   ✅ Deleted ${rgbResult.deletedCount} RGB Tracking records`);

    // 2. Delete Cash Collections
    const collectionResult = await CashCollection.deleteMany({});
    console.log(`   ✅ Deleted ${collectionResult.deletedCount} Cash Collections`);

    // 3. Delete Driver Dispatches
    const dispatchResult = await DriverDispatch.deleteMany({});
    console.log(`   ✅ Deleted ${dispatchResult.deletedCount} Driver Dispatches`);

    // 4. Delete Pick Lists
    const pickListResult = await PickListExtracted.deleteMany({});
    console.log(`   ✅ Deleted ${pickListResult.deletedCount} Pick Lists`);

    // 5. Delete LOAD batches (items loaded on vehicles)
    const loadBatchResult = await StockIn.deleteMany({ 
      batchNumber: { $regex: '^LOAD-' } 
    });
    console.log(`   ✅ Deleted ${loadBatchResult.deletedCount} LOAD batches from stock`);

    // Verify deletion
    console.log('\n' + '='.repeat(60));
    console.log('\n✅ Cleanup Complete!\n');

    const remainingPickLists = await PickListExtracted.countDocuments();
    const remainingDispatches = await DriverDispatch.countDocuments();
    const remainingCollections = await CashCollection.countDocuments();
    const remainingRGB = await RGBTracking.countDocuments();
    const remainingLoadBatches = await StockIn.countDocuments({ 
      batchNumber: { $regex: '^LOAD-' } 
    });

    console.log('📊 Remaining Data:');
    console.log(`   Pick Lists:        ${remainingPickLists}`);
    console.log(`   Driver Dispatches: ${remainingDispatches}`);
    console.log(`   Cash Collections:  ${remainingCollections}`);
    console.log(`   RGB Tracking:      ${remainingRGB}`);
    console.log(`   LOAD Batches:      ${remainingLoadBatches}`);

    // Show preserved data
    const { default: Driver } = await import('../src/models/Driver.js');
    const { default: Product } = await import('../src/models/Product.js');
    
    const driverCount = await Driver.countDocuments();
    const productCount = await Product.countDocuments();
    const regularStockCount = await StockIn.countDocuments();

    console.log('\n✅ Preserved Data:');
    console.log(`   Drivers:           ${driverCount}`);
    console.log(`   Products:          ${productCount}`);
    console.log(`   Stock Records:     ${regularStockCount}`);

    console.log('\n' + '='.repeat(60));
    console.log('\n🎉 Database cleaned successfully!');
    console.log('✅ Ready to upload new pick lists\n');

    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB\n');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

cleanData();
