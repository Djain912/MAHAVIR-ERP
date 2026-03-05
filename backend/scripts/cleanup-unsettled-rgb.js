/**
 * Cleanup Script: Remove RGB data from unsettled CashCollections
 * 
 * This script:
 * 1. Finds all CashCollections where segregationStatus != 'Fully Segregated' 
 *    that have rgbCalculation data
 * 2. Removes rgbCalculation from those CashCollection documents
 * 3. Deletes corresponding RGBTracking entries for those unsettled collections
 * 4. Reverses CRT stock updates for unsettled collections that had emptyBottlesReceived > 0
 * 
 * Safe to run multiple times — idempotent.
 * 
 * Usage: cd backend && node scripts/cleanup-unsettled-rgb.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

async function cleanup() {
  console.log('🔗 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected');

  const CashCollection = (await import('../src/models/CashCollection.js')).default;
  const RGBTracking = (await import('../src/models/RGBTracking.js')).default;
  const Product = (await import('../src/models/Product.js')).default;

  // 1. Find unsettled collections that have rgbCalculation
  const unsettledWithRgb = await CashCollection.find({
    segregationStatus: { $ne: 'Fully Segregated' },
    'rgbCalculation': { $exists: true, $ne: null }
  }).select('_id driverId emptyBottlesReceived commonCollection.emptyBottlesReceived rgbCalculation segregationStatus crtStockProcessed').lean();

  console.log(`\n📊 Found ${unsettledWithRgb.length} unsettled collections with rgbCalculation data`);

  if (unsettledWithRgb.length === 0) {
    console.log('✅ Nothing to clean up — all rgbCalculation data belongs to settled collections');
    await mongoose.disconnect();
    return;
  }

  // Log what we'll clean
  for (const c of unsettledWithRgb) {
    console.log(`  Collection ${c._id}: status=${c.segregationStatus}, rgb.dayWiseShort=${c.rgbCalculation?.dayWiseShort}, emptyBottles=${c.emptyBottlesReceived || c.commonCollection?.emptyBottlesReceived || 0}`);
  }

  // 2. Remove rgbCalculation from unsettled CashCollection documents
  const unsettledIds = unsettledWithRgb.map(c => c._id);
  const unsetResult = await CashCollection.updateMany(
    { _id: { $in: unsettledIds } },
    { $unset: { rgbCalculation: '' } }
  );
  console.log(`\n✅ Removed rgbCalculation from ${unsetResult.modifiedCount} unsettled collections`);

  // 3. Delete RGBTracking entries for unsettled collections
  const rgbTrackingResult = await RGBTracking.deleteMany({
    cashCollectionId: { $in: unsettledIds }
  });
  console.log(`✅ Deleted ${rgbTrackingResult.deletedCount} RGBTracking entries for unsettled collections`);

  // 4. Reverse CRT stock for unsettled collections
  // Only reverse if driver submit would have added to CRT (before our code change)
  let totalCrtReversed = 0;
  for (const c of unsettledWithRgb) {
    const emptyBottles = c.emptyBottlesReceived || c.commonCollection?.emptyBottlesReceived || 0;
    if (emptyBottles > 0) {
      // The old code added emptyBottles to CRT on driver submit
      // We need to reverse that for unsettled collections
      totalCrtReversed += emptyBottles;
    }
  }

  if (totalCrtReversed > 0) {
    const crtProduct = await Product.findOne({ code: 'CRT' });
    if (crtProduct) {
      const oldQty = crtProduct.quantity;
      await Product.findOneAndUpdate(
        { code: 'CRT' },
        { $inc: { quantity: -totalCrtReversed } }
      );
      console.log(`✅ Reversed CRT stock: ${oldQty} → ${oldQty - totalCrtReversed} (removed ${totalCrtReversed} from ${unsettledWithRgb.filter(c => (c.emptyBottlesReceived || c.commonCollection?.emptyBottlesReceived || 0) > 0).length} unsettled collections)`);
    } else {
      console.log('⚠️ CRT product not found — no stock reversal needed');
    }
  } else {
    console.log('ℹ️ No CRT stock reversal needed (no unsettled collections had emptyBottles > 0)');
  }

  // 5. Summary
  console.log('\n📋 CLEANUP SUMMARY:');
  console.log(`   - CashCollections cleaned: ${unsetResult.modifiedCount}`);
  console.log(`   - RGBTracking entries deleted: ${rgbTrackingResult.deletedCount}`);
  console.log(`   - CRT stock reversed: ${totalCrtReversed}`);

  // Also show stats for settled collections (should remain untouched)
  const settledWithRgb = await CashCollection.countDocuments({
    segregationStatus: 'Fully Segregated',
    'rgbCalculation': { $exists: true, $ne: null }
  });
  console.log(`\n   ✅ Settled collections with rgbCalculation (untouched): ${settledWithRgb}`);

  await mongoose.disconnect();
  console.log('\n✅ Done. Disconnected from MongoDB.');
}

cleanup().catch(err => {
  console.error('❌ Cleanup failed:', err);
  process.exit(1);
});
