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

  const driver = await db.collection('drivers').findOne({ 
    name: { $regex: /^shailesh$/i }
  });

  if (!driver) {
    console.log('❌ Shailesh not found');
    await mongoose.disconnect();
    return;
  }

  const mar20Start = new Date('2026-03-20T00:00:00.000Z');
  const mar20End = new Date('2026-03-20T23:59:59.999Z');

  const collection = await db.collection('cashcollections').findOne(
    { driverId: driver._id, collectionDate: { $gte: mar20Start, $lte: mar20End } }
  );

  if (!collection) {
    console.log('❌ Collection not found');
    await mongoose.disconnect();
    return;
  }

  console.log('=== CASH COLLECTION RGB FIELDS ===');
  console.log(`Day-Wise Short/More: ${collection.dayWiseShortMore}`);
  console.log(`Cumulative Short/More: ${collection.cumulativeShortMore}\n`);

  console.log('=== DRIVER SETTLEMENT DATA ===');
  if (collection.driverSettlement) {
    console.log(JSON.stringify(collection.driverSettlement, null, 2));
  } else {
    console.log('(No driverSettlement field)');
  }

  console.log('\n=== RGB TRACKING ===');
  if (collection.rgbTracking) {
    console.log(JSON.stringify(collection.rgbTracking, null, 2));
  } else {
    console.log('(No rgbTracking field)');
  }

  console.log('\n=== SALES QTY OVERRIDES ===');
  if (collection.salesQtyOverrides) {
    console.log(JSON.stringify(collection.salesQtyOverrides, null, 2));
  } else {
    console.log('(No overrides)');
  }

  // Also check the picklistLines to calculate expected load
  console.log('\n=== PICKLIST LINES (first 3) ===');
  if (collection.picklistLines && collection.picklistLines.length > 0) {
    const loadQty = collection.picklistLines.reduce((sum, line) => sum + (line.quantity || 0), 0);
    console.log(`Total Load from ${collection.picklistLines.length} lines: ${loadQty}`);
  }

  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error('ERROR:', e.message);
  try { await mongoose.disconnect(); } catch(_) {}
  process.exit(1);
});
