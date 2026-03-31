import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const sumItems = (items = []) => items.reduce(
  (sum, item) => sum + (item?.total || ((item?.quantity || 0) * (item?.price || 0))),
  0
);

async function run() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.db;
    const col = db.collection('cashcollections');

    const candidates = await col.find({
      picklistCollection: { $exists: true },
      $or: [
        { 'picklistCollection.billCancelItems.0': { $exists: true } },
        { 'billCancelItems.0': { $exists: true } }
      ]
    }).toArray();

    console.log(`Candidates: ${candidates.length}`);

    let fixed = 0;
    let reviewed = 0;

    for (const doc of candidates) {
      reviewed += 1;

      const picklistItemsTotal = sumItems(doc.picklistCollection?.billCancelItems || []);
      const counterItemsTotal = sumItems(doc.counterSalesCollection?.billCancelItems || []) +
        (doc.counterSalesCollection?.orders || []).reduce((s, o) => s + sumItems(o?.billCancelItems || []), 0);

      const storedPicklist = doc.picklistCollection?.totalBillCancelAmount ?? doc.picklistCollection?.billCancelAmount ?? 0;
      const storedManual = doc.manualProductsCollection?.totalBillCancelAmount || 0;
      const storedCounter = doc.counterSalesCollection?.totalBillCancelAmount || 0;

      let derivedPicklist = picklistItemsTotal;

      // Legacy fallback: if only root has items/amount and counter has none, treat as picklist.
      if (derivedPicklist === 0 && counterItemsTotal === 0) {
        const rootItemsTotal = sumItems(doc.billCancelItems || []);
        const rootStored = doc.totalBillCancelAmount || 0;
        derivedPicklist = rootItemsTotal !== 0 ? rootItemsTotal : rootStored;
      }

      if (derivedPicklist === 0 || storedPicklist === derivedPicklist) {
        continue;
      }

      const finalCounter = storedCounter || counterItemsTotal;
      const grandBillCancel = derivedPicklist + storedManual + finalCounter;

      const result = await col.updateOne(
        { _id: doc._id },
        {
          $set: {
            'picklistCollection.totalBillCancelAmount': derivedPicklist,
            'picklistCollection.billCancelAmount': derivedPicklist,
            'counterSalesCollection.totalBillCancelAmount': finalCounter,
            'grandTotals.totalBillCancelled': grandBillCancel,
            totalBillCancelAmount: grandBillCancel
          }
        }
      );

      if (result.modifiedCount > 0) {
        fixed += 1;
      }
    }

    console.log(`Reviewed: ${reviewed}`);
    console.log(`Fixed: ${fixed}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Failed:', err.message);
    process.exit(1);
  }
}

run();
