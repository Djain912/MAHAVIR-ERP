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
const c = await db.collection('cashcollections').findOne({ _id: id });

const pickExpected = Number(c?.picklistCollection?.expectedAmount || 0);
const pickCash = Number(c?.picklistCollection?.cashCollection?.totalCash || 0);
const pickCheque = Number(c?.picklistCollection?.chequeAmount || 0);
const pickCredit = Number(c?.picklistCollection?.creditAmount || 0);
const pickBillCancel = Number(c?.picklistCollection?.totalBillCancelAmount || c?.picklistCollection?.billCancelAmount || 0);
const dailyExpense = Number(c?.commonCollection?.dailyExpenseAmount || c?.dailyExpenseAmount || 0);
const pickVariance = pickExpected - (pickBillCancel + pickCash + pickCheque + pickCredit + dailyExpense);

const ctrExpected = Number(c?.counterSalesCollection?.expectedAmount || c?.counterSalesCollection?.totalExpected || 0);
const ctrCash = Number(c?.counterSalesCollection?.cashCollection?.totalCash || c?.counterSalesCollection?.totalCashCollected || 0);
const ctrCheque = Number(c?.counterSalesCollection?.chequeAmount || c?.counterSalesCollection?.totalChequeCollected || 0);
const ctrCredit = Number(c?.counterSalesCollection?.creditAmount || c?.counterSalesCollection?.totalCreditGiven || 0);
const ctrBillCancel = Number(c?.counterSalesCollection?.totalBillCancelAmount || c?.counterSalesCollection?.billCancelAmount || 0);
const ctrVariance = ctrExpected - (ctrBillCancel + ctrCash + ctrCheque + ctrCredit);

console.log(JSON.stringify({
  id: c._id,
  driverName: c.driverName,
  collectionDate: c.collectionDate,
  picklist: {
    expected: pickExpected,
    cash: pickCash,
    cheque: pickCheque,
    credit: pickCredit,
    billCancel: pickBillCancel,
    dailyExpense,
    variance: pickVariance
  },
  counter: {
    expected: ctrExpected,
    cash: ctrCash,
    cheque: ctrCheque,
    credit: ctrCredit,
    billCancel: ctrBillCancel,
    variance: ctrVariance
  },
  top: {
    totalBillCancelAmount: c.totalBillCancelAmount,
    totalAmount: c.totalAmount,
    totalCashCollected: c.totalCashCollected,
    totalChequeReceived: c.totalChequeReceived,
    totalCreditGiven: c.totalCreditGiven,
    creditReceivedCash: c.creditReceivedCash,
    dailyExpenseAmount: c.dailyExpenseAmount
  },
  grandTotals: c.grandTotals
}, null, 2));

await mongoose.disconnect();
