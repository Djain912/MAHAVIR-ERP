import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CashCollection = db.collection('cashcollections');

// Calculate cashShortMore for settled only (matching the backend logic)
const settledDocs = await CashCollection.find({ segregationStatus: 'Fully Segregated' }).toArray();

let totalCashShortMore = 0;
for (const c of settledDocs) {
  const plExpected = c.picklistCollection?.expectedAmount || 0;
  const plCash = c.picklistCollection?.cashCollection?.totalCash || 0;
  const plCheque = c.picklistCollection?.chequeAmount || 0;
  const plCredit = c.picklistCollection?.creditAmount || 0;
  const plBillCancelAmt = c.picklistCollection?.totalBillCancelAmount || c.picklistCollection?.billCancelAmount || 0;
  const plDailyExpense = c.commonCollection?.dailyExpenseAmount || c.dailyExpenseAmount || 0;
  const cashShortMore = plExpected - (plBillCancelAmt + plCash + plCheque + plCredit + plDailyExpense);
  totalCashShortMore += cashShortMore;
}
console.log('Cash Short/More (settled only):', totalCashShortMore.toFixed(2));

// Now with ALL collections
const allDocs = await CashCollection.find({}).toArray();
let allCashShortMore = 0;
for (const c of allDocs) {
  const plExpected = c.picklistCollection?.expectedAmount || 0;
  const plCash = c.picklistCollection?.cashCollection?.totalCash || 0;
  const plCheque = c.picklistCollection?.chequeAmount || 0;
  const plCredit = c.picklistCollection?.creditAmount || 0;
  const plBillCancelAmt = c.picklistCollection?.totalBillCancelAmount || c.picklistCollection?.billCancelAmount || 0;
  const plDailyExpense = c.commonCollection?.dailyExpenseAmount || c.dailyExpenseAmount || 0;
  const cashShortMore = plExpected - (plBillCancelAmt + plCash + plCheque + plCredit + plDailyExpense);
  allCashShortMore += cashShortMore;
}
console.log('Cash Short/More (ALL):', allCashShortMore.toFixed(2));

await mongoose.disconnect();
