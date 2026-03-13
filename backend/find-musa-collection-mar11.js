import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!uri) throw new Error('MONGODB_URI not set');

await mongoose.connect(uri);
const db = mongoose.connection.db;

const from = new Date('2026-03-10T18:30:00.000Z');
const to = new Date('2026-03-11T18:29:59.999Z');

const docs = await db.collection('cashcollections').find({
  collectionDate: { $gte: from, $lte: to }
}).project({
  driverName: 1,
  collectionDate: 1,
  totalAmount: 1,
  totalCashCollected: 1,
  totalChequeReceived: 1,
  totalCreditGiven: 1,
  creditReceivedCash: 1,
  totalBillCancelAmount: 1,
  billCancelItems: 1,
  counterSalesCollection: 1
}).toArray();

console.log('count =', docs.length);
for (const d of docs) {
  const allItems = [
    ...(d.billCancelItems || []),
    ...(d.counterSalesCollection?.billCancelItems || []),
    ...((d.counterSalesCollection?.orders || []).flatMap(o => o.billCancelItems || []))
  ];
  const crateItems = allItems.filter(i => /crate/i.test(String(i.productName || i.productCode || '')));
  console.log(JSON.stringify({
    id: d._id,
    driverName: d.driverName,
    collectionDate: d.collectionDate,
    totalAmount: d.totalAmount,
    totalCashCollected: d.totalCashCollected,
    totalChequeReceived: d.totalChequeReceived,
    totalCreditGiven: d.totalCreditGiven,
    creditReceivedCash: d.creditReceivedCash,
    totalBillCancelAmount: d.totalBillCancelAmount,
    crateItems
  }));
}

await mongoose.disconnect();
