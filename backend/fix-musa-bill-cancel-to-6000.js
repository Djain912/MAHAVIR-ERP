/**
 * Fix Musa 11-Mar-2026 bill-cancel crate entry:
 * - Crate qty -30 should have price 200
 * - Item total should be 6000
 * - Collection totalBillCancelAmount should be 6000
 *
 * Run:
 *   node fix-musa-bill-cancel-to-6000.js --dry-run
 *   node fix-musa-bill-cancel-to-6000.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

const TARGET_DRIVER = /musa/i;
// 11-Mar-2026 IST day range
const DATE_FROM = new Date('2026-03-10T18:30:00.000Z');
const DATE_TO = new Date('2026-03-11T18:29:59.999Z');

function patchItems(items = []) {
  let changed = 0;
  const patched = items.map((item) => {
    const name = String(item.productName || item.productCode || '').toLowerCase();
    const qty = Number(item.quantity || 0);
    const isTarget = name.includes('crate') && qty === -30;

    if (!isTarget) return item;

    changed += 1;
    return {
      ...item,
      price: 200,
      total: 6000
    };
  });

  return { patched, changed };
}

async function main() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;

  console.log('Connected to MongoDB.');
  console.log(DRY_RUN ? '=== DRY RUN ===' : '=== LIVE RUN ===');

  const candidates = await db.collection('cashcollections').find({
    driverName: TARGET_DRIVER,
    collectionDate: { $gte: DATE_FROM, $lte: DATE_TO }
  }).toArray();

  if (candidates.length === 0) {
    console.log('No matching Musa collections found for 11-Mar-2026.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found ${candidates.length} candidate collection(s).`);

  let modifiedDocs = 0;

  for (const doc of candidates) {
    let totalChanges = 0;

    // Top-level billCancelItems
    const topPatch = patchItems(doc.billCancelItems || []);
    totalChanges += topPatch.changed;

    // picklistCollection.billCancelItems
    const pickPatch = patchItems(doc.picklistCollection?.billCancelItems || []);
    totalChanges += pickPatch.changed;

    // counterSalesCollection.billCancelItems
    const csPatch = patchItems(doc.counterSalesCollection?.billCancelItems || []);
    totalChanges += csPatch.changed;

    // counterSalesCollection.orders[].billCancelItems
    const orders = doc.counterSalesCollection?.orders || [];
    let orderChanges = 0;
    const patchedOrders = orders.map((order) => {
      const orderPatch = patchItems(order.billCancelItems || []);
      orderChanges += orderPatch.changed;
      return {
        ...order,
        billCancelItems: orderPatch.patched
      };
    });
    totalChanges += orderChanges;

    console.log(`\nCollection: ${doc._id}`);
    console.log(`Driver: ${doc.driverName} | Date: ${doc.collectionDate?.toISOString?.() || doc.collectionDate}`);
    console.log(`Matched bill-cancel crate items: ${totalChanges}`);

    if (totalChanges === 0) {
      console.log('No target crate item found in this collection. Skipping.');
      continue;
    }

    const update = {
      billCancelItems: topPatch.patched,
      totalBillCancelAmount: 6000,
      picklistCollection: {
        ...(doc.picklistCollection || {}),
        billCancelItems: pickPatch.patched
      },
      counterSalesCollection: {
        ...(doc.counterSalesCollection || {}),
        billCancelItems: csPatch.patched,
        totalBillCancelAmount: 6000,
        orders: patchedOrders
      }
    };

    if (!DRY_RUN) {
      await db.collection('cashcollections').updateOne(
        { _id: doc._id },
        { $set: update }
      );
    }

    modifiedDocs += 1;
    console.log(DRY_RUN ? 'Previewed changes.' : 'Updated successfully.');
  }

  console.log(`\nDone. Collections ${DRY_RUN ? 'to modify' : 'modified'}: ${modifiedDocs}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
