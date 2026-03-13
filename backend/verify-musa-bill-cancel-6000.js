import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
await mongoose.connect(uri);
const db = mongoose.connection.db;

const id = new mongoose.Types.ObjectId('69b166ce80b84d72fe362507');
const doc = await db.collection('cashcollections').findOne({ _id: id });

const items = [
  ...(doc.billCancelItems || []),
  ...(doc.counterSalesCollection?.billCancelItems || []),
  ...((doc.counterSalesCollection?.orders || []).flatMap(o => o.billCancelItems || []))
].filter(i => /crate/i.test(String(i.productName || i.productCode || '')));

console.log(JSON.stringify({
  id: doc._id,
  collectionDate: doc.collectionDate,
  totalBillCancelAmount: doc.totalBillCancelAmount,
  counterSalesTotalBillCancelAmount: doc.counterSalesCollection?.totalBillCancelAmount,
  counterSalesTotalBillCancelled: doc.counterSalesCollection?.totalBillCancelled,
  grandTotals: doc.grandTotals,
  crateItems: items
}, null, 2));

await mongoose.disconnect();
