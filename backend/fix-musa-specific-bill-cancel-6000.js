import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');
const TARGET_ID = new mongoose.Types.ObjectId('69b166ce80b84d72fe362507');

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI not set');

  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const doc = await db.collection('cashcollections').findOne({ _id: TARGET_ID });
  if (!doc) throw new Error('Target collection not found');

  const patchItems = (items = []) => {
    let changed = 0;
    const out = items.map((item) => {
      const name = String(item.productName || item.productCode || '').toLowerCase();
      if (name.includes('crate') && Number(item.quantity || 0) === -30) {
        changed += 1;
        return { ...item, price: 200, total: 6000 };
      }
      return item;
    });
    return { out, changed };
  };

  const top = patchItems(doc.billCancelItems || []);
  const pick = patchItems(doc.picklistCollection?.billCancelItems || []);
  const cs = patchItems(doc.counterSalesCollection?.billCancelItems || []);

  const orders = doc.counterSalesCollection?.orders || [];
  let orderChanges = 0;
  const patchedOrders = orders.map((order) => {
    const p = patchItems(order.billCancelItems || []);
    orderChanges += p.changed;
    return { ...order, billCancelItems: p.out };
  });

  const totalMatches = top.changed + pick.changed + cs.changed + orderChanges;

  console.log('Target:', String(doc._id), doc.driverName, doc.collectionDate);
  console.log('Matched crate items:', totalMatches);

  if (totalMatches === 0) {
    console.log('No matching crate item found. No update applied.');
    await mongoose.disconnect();
    return;
  }

  const setDoc = {
    billCancelItems: top.out,
    totalBillCancelAmount: 6000,
    counterSalesCollection: {
      ...(doc.counterSalesCollection || {}),
      billCancelItems: cs.out,
      totalBillCancelAmount: 6000,
      orders: patchedOrders,
      totalBillCancelled: 6000
    },
    picklistCollection: {
      ...(doc.picklistCollection || {}),
      billCancelItems: pick.out
    },
    updatedAt: new Date()
  };

  if (doc.grandTotals && typeof doc.grandTotals === 'object') {
    setDoc.grandTotals = {
      ...doc.grandTotals,
      totalBillCancelled: 6000,
      counterSalesBillCancel: 6000,
      totalBillCancel: 6000
    };
  }

  if (DRY_RUN) {
    console.log('DRY RUN: would set totalBillCancelAmount = 6000 and crate row price/total to 200/6000');
    await mongoose.disconnect();
    return;
  }

  const result = await db.collection('cashcollections').updateOne(
    { _id: TARGET_ID },
    { $set: setDoc }
  );

  console.log(`Updated: matched=${result.matchedCount}, modified=${result.modifiedCount}`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
