import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const sumItems = (items = []) => items.reduce(
  (sum, item) => sum + (item?.total || ((item?.quantity || 0) * (item?.price || 0))),
  0
);

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const col = db.collection('cashcollections');

  const docs = await col.find({
    collectionDate: { $gte: new Date('2026-03-27T00:00:00'), $lt: new Date('2026-03-28T00:00:00') }
  }).toArray();

  for (const d of docs) {
    const picklistField = d.picklistCollection?.totalBillCancelAmount ?? d.picklistCollection?.billCancelAmount ?? 0;
    const picklistItems = sumItems(d.picklistCollection?.billCancelItems || []);
    const topItems = sumItems(d.billCancelItems || []);

    const isInteresting = picklistItems !== 0 || topItems !== 0 || picklistField !== 0;
    if (!isInteresting) continue;

    const cash = d.picklistCollection?.cashCollection?.totalCash || 0;
    const cheque = d.picklistCollection?.chequeAmount || 0;
    const credit = d.picklistCollection?.creditAmount || 0;
    const exp = d.picklistCollection?.expectedAmount || 0;
    const expn = d.commonCollection?.dailyExpenseAmount || d.dailyExpenseAmount || 0;
    const varianceUsingField = exp - (picklistField + cash + cheque + credit + expn);

    console.log('---');
    console.log('id:', d._id.toString());
    console.log('driverId:', d.driverId?.toString?.() || d.driverId);
    console.log('date:', d.collectionDate);
    console.log('picklist total field:', picklistField);
    console.log('picklist items total:', picklistItems);
    console.log('top items total:', topItems);
    console.log('root totalBillCancelAmount:', d.totalBillCancelAmount || 0);
    console.log('grandTotals.totalBillCancelled:', d.grandTotals?.totalBillCancelled || 0);
    console.log('computed variance (using picklist field):', varianceUsingField);
  }

  await mongoose.disconnect();
}

run().catch(err => {
  console.error(err.message);
  process.exit(1);
});
