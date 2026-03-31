import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function run() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const db = mongoose.connection.db;
    const col = db.collection('cashcollections');

    const docs = await col.find({}).toArray();
    let fixed = 0;

    for (const d of docs) {
      const pick = d.picklistCollection?.totalBillCancelAmount ?? d.picklistCollection?.billCancelAmount ?? 0;
      const man = d.manualProductsCollection?.totalBillCancelAmount || 0;
      const ctr = d.counterSalesCollection?.totalBillCancelAmount || 0;
      const computedGrand = pick + man + ctr;

      const currGrand = d.grandTotals?.totalBillCancelled ?? 0;
      const currRoot = d.totalBillCancelAmount ?? 0;

      if (currGrand === computedGrand && currRoot === computedGrand) continue;

      const set = {
        totalBillCancelAmount: computedGrand,
        'grandTotals.totalBillCancelled': computedGrand
      };

      const result = await col.updateOne({ _id: d._id }, { $set: set });
      if (result.modifiedCount > 0) fixed += 1;
    }

    console.log(`Checked: ${docs.length}`);
    console.log(`Fixed: ${fixed}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (e) {
    console.error('Failed:', e.message);
    process.exit(1);
  }
}

run();
