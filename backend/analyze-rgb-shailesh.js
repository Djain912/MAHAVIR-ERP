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

  // Find Shailesh
  const driver = await db.collection('drivers').findOne({ 
    name: { $regex: /^shailesh$/i }
  });

  if (!driver) {
    console.log('❌ Shailesh not found');
    await mongoose.disconnect();
    return;
  }

  // Find collection on 3/20/2026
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

  console.log('=== PICKLIST ANALYSIS ===\n');

  // Check pickListLines for RGB items
  if (collection.picklistLines && collection.picklistLines.length > 0) {
    const rgbItems = collection.picklistLines.filter(line => {
      const cat1 = (line.category1 || '').toUpperCase();
      const cat2 = (line.category2 || '').toUpperCase();
      return cat1.includes('RGB') || cat2.includes('RGB');
    });

    console.log(`Total Picklist Items: ${collection.picklistLines.length}`);
    console.log(`RGB Items in Picklist: ${rgbItems.length}\n`);

    if (rgbItems.length > 0) {
      console.log('RGB Items:');
      let rgbLoadTotal = 0, rgbSellTotal = 0;
      rgbItems.forEach((item, idx) => {
        console.log(`  ${idx + 1}. ${item.productName || item.code}`);
        console.log(`     Load: ${item.loQty}, Sell: ${item.sellQty}`);
        rgbLoadTotal += (item.loQty || 0);
        rgbSellTotal += (item.sellQty || 0);
      });
      console.log(`\n📦 RGB Total Load: ${rgbLoadTotal}`);
      console.log(`📦 RGB Total Sell: ${rgbSellTotal}`);
      console.log(`📊 Day-Wise Short (RGB only) = Load - Sell + Return = ${rgbLoadTotal} - ${rgbSellTotal} + 0 = ${rgbLoadTotal - rgbSellTotal}`);
    }
  }

  console.log('\n=== SALES QTY OVERRIDE ===');
  if (collection.salesQtyOverrides) {
    console.log(JSON.stringify(collection.salesQtyOverrides, null, 2));
    const { picklistSold, counterSold, picklistBillCancel, counterBillCancel, totalNet } = collection.salesQtyOverrides;
    console.log(`\nTotal = ${picklistSold} + ${counterSold} + (BC) ${picklistBillCancel} + ${counterBillCancel} = ${totalNet}`);
  }

  console.log('\n=== RGB CALCULATION ===');
  if (collection.rgbCalculation) {
    console.log(JSON.stringify(collection.rgbCalculation, null, 2));
  } else {
    console.log('(No rgbCalculation stored)');
  }

  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error('ERROR:', e.message);
  try { await mongoose.disconnect(); } catch(_) {}
  process.exit(1);
});
