import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!uri) throw new Error('MONGODB_URI not set');

const TARGET_ID = new mongoose.Types.ObjectId('69b166ce80b84d72fe362507');
const DRY_RUN = process.argv.includes('--dry-run');

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

await mongoose.connect(uri);
const db = mongoose.connection.db;

const c = await db.collection('cashcollections').findOne({ _id: TARGET_ID });
if (!c) throw new Error('Collection not found');

const totalBillCancel = 6000;

const pickExpected = Number(c?.picklistCollection?.expectedAmount || 0);
const pickCash = Number(c?.picklistCollection?.cashCollection?.totalCash || 0);
const pickCheque = Number(c?.picklistCollection?.chequeAmount || 0);
const pickCredit = Number(c?.picklistCollection?.creditAmount || 0);
const dailyExpense = Number(c?.commonCollection?.dailyExpenseAmount || c?.dailyExpenseAmount || 0);

const counterExpected = Number(c?.counterSalesCollection?.expectedAmount || c?.counterSalesCollection?.totalExpected || 0);
const counterCash = Number(c?.counterSalesCollection?.cashCollection?.totalCash || c?.counterSalesCollection?.totalCashCollected || 0);
const counterCheque = Number(c?.counterSalesCollection?.chequeAmount || c?.counterSalesCollection?.totalChequeCollected || 0);
const counterCredit = Number(c?.counterSalesCollection?.creditAmount || c?.counterSalesCollection?.totalCreditGiven || 0);

// Put this crate bill-cancel in PICKLIST section (UI variance card reads picklist fields)
const pickBillCancel = totalBillCancel;
const counterBillCancel = 0;

const pickVariance = round2(pickExpected - (pickBillCancel + pickCash + pickCheque + pickCredit + dailyExpense));
const counterVariance = round2(counterExpected - (counterBillCancel + counterCash + counterCheque + counterCredit));

const totalCashCollected = Number(c.totalCashCollected || 0);
const totalChequeCollected = Number(c.totalChequeReceived || 0);
const totalCreditGiven = Number(c.totalCreditGiven || 0);
const totalCreditReceived = Number(c.creditReceivedCash || 0) + Number(c.creditReceivedCheque || 0);
const totalBounceReceived = Number(c.bounceReceivedCash || 0) + Number(c.bounceReceivedCheque || 0);

const grandExpected = Number(c?.grandTotals?.totalExpected || (pickExpected + counterExpected));
const totalAccountedFor = totalCashCollected + totalChequeCollected + totalCreditGiven + totalBillCancel + dailyExpense;
const grandVariance = round2(grandExpected - totalAccountedFor);
const previousVariance = Number(c.previousVariance || 0);
const cumulativeVariance = round2(previousVariance + grandVariance);

const patch = {
  totalBillCancelAmount: totalBillCancel,
  picklistCollection: {
    ...(c.picklistCollection || {}),
    totalBillCancelAmount: pickBillCancel,
    billCancelAmount: pickBillCancel,
    variance: pickVariance
  },
  counterSalesCollection: {
    ...(c.counterSalesCollection || {}),
    totalBillCancelAmount: counterBillCancel,
    billCancelAmount: counterBillCancel,
    totalBillCancelled: counterBillCancel,
    variance: counterVariance,
    totalVariance: counterVariance
  },
  grandTotals: {
    ...(c.grandTotals || {}),
    totalExpected: grandExpected,
    totalBillCancelled: totalBillCancel,
    totalCashCollected,
    totalChequeCollected,
    totalCreditGiven,
    totalCreditReceived,
    totalBounceReceived,
    totalCollected: Number(c?.grandTotals?.totalCollected || 0),
    variance: grandVariance,
    cumulativeVariance
  },
  updatedAt: new Date()
};

console.log(JSON.stringify({
  id: String(c._id),
  dryRun: DRY_RUN,
  before: {
    pickBillCancel: c?.picklistCollection?.totalBillCancelAmount || c?.picklistCollection?.billCancelAmount || 0,
    counterBillCancel: c?.counterSalesCollection?.totalBillCancelAmount || c?.counterSalesCollection?.billCancelAmount || 0,
    pickVariance: c?.picklistCollection?.variance,
    counterVariance: c?.counterSalesCollection?.variance,
    grandVariance: c?.grandTotals?.variance
  },
  after: {
    pickBillCancel,
    counterBillCancel,
    pickVariance,
    counterVariance,
    grandVariance,
    cumulativeVariance
  }
}, null, 2));

if (!DRY_RUN) {
  const res = await db.collection('cashcollections').updateOne({ _id: TARGET_ID }, { $set: patch });
  console.log(`updated: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
}

await mongoose.disconnect();
