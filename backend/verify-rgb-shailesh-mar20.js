/**
 * Verify RGB Short/More calculations for Shailesh on 3/20/2026
 * Check if Day-Wise Short/More (217.08) and Cumulative (212.08) are correct
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

async function main() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGODB_URI not set');

  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  console.log('Connected to MongoDB\n');

  // Find Shailesh driver
  const driver = await db.collection('drivers').findOne({ 
    $or: [
      { name: { $regex: /^shailesh$/i } },
      { name: { $regex: /shailesh/i } }
    ]
  });

  if (!driver) {
    console.log('❌ Shailesh driver not found');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found driver: ${driver.name} (ID: ${driver._id})\n`);

  // Find collection for 3/20/2026
  const mar20Start = new Date('2026-03-20T00:00:00.000Z');
  const mar20End = new Date('2026-03-20T23:59:59.999Z');

  const collection = await db.collection('cashcollections').findOne({
    driverId: driver._id,
    collectionDate: { $gte: mar20Start, $lte: mar20End }
  });

  if (!collection) {
    console.log('❌ No collection found for Shailesh on 3/20/2026');
    await mongoose.disconnect();
    return;
  }

  console.log(`Collection Date: ${new Date(collection.collectionDate).toISOString().slice(0, 10)}`);
  console.log(`Collection ID: ${collection._id}\n`);

  // Check RGB tracking record
  const rgbTracking = await db.collection('rgbtrackings').findOne({
    collectionId: collection._id,
    driverId: driver._id
  });

  if (!rgbTracking) {
    console.log('❌ No RGB tracking found for this collection');
    await mongoose.disconnect();
    return;
  }

  console.log('=== CURRENT RGB VALUES ===');
  console.log(`RGB Load (from loadout): ${rgbTracking.rgbLoad}`);
  console.log(`Sell Qty (from settlement): ${rgbTracking.sellQty}`);
  console.log(`Actual Return (returned items): ${rgbTracking.actualReturn}`);
  console.log(`Day-Wise Short/More: ${rgbTracking.dayWiseShortMore}`);
  console.log(`Cumulative Short/More: ${rgbTracking.cumulativeShortMore}\n`);

  // Calculate expected day-wise short/more
  const expectedDayWiseShort = rgbTracking.rgbLoad - rgbTracking.sellQty + rgbTracking.actualReturn;
  console.log('=== CALCULATION ===');
  console.log(`Expected Day-Wise Short/More = Load - Sell Qty + Return`);
  console.log(`Expected = ${rgbTracking.rgbLoad} - ${rgbTracking.sellQty} + ${rgbTracking.actualReturn}`);
  console.log(`Expected = ${expectedDayWiseShort}\n`);

  // Check SALES qty override
  console.log('=== SALES QTY OVERRIDE (if any) ===');
  if (collection.salesQtyOverrides) {
    console.log(JSON.stringify(collection.salesQtyOverrides, null, 2));
  } else {
    console.log('No overrides found');
  }

  // Verify
  console.log('\n=== VERIFICATION ===');
  const dayWiseCorrect = Math.abs(rgbTracking.dayWiseShortMore - expectedDayWiseShort) < 0.01;
  
  if (dayWiseCorrect) {
    console.log(`✅ Day-Wise Short/More is CORRECT: ${rgbTracking.dayWiseShortMore} ≈ ${expectedDayWiseShort}`);
  } else {
    console.log(`❌ Day-Wise Short/More is WRONG!`);
    console.log(`   Current: ${rgbTracking.dayWiseShortMore}`);
    console.log(`   Expected: ${expectedDayWiseShort}`);
    console.log(`   Difference: ${Math.abs(rgbTracking.dayWiseShortMore - expectedDayWiseShort)}`);
  }

  // For cumulative, we'd need to check previous days, but we can at least flag if it looks suspicious
  console.log(`\nCumulative Short/More: ${rgbTracking.cumulativeShortMore}`);
  console.log('(Cumulative requires calculation across all days for verification)');

  await mongoose.disconnect();
  console.log('\n✅ Verification complete');
}

main().catch(async (error) => {
  console.error('ERROR:', error.message);
  try {
    await mongoose.disconnect();
  } catch (_) {}
  process.exit(1);
});
