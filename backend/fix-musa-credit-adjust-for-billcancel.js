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

const oldCreditTop = Number(c.totalCreditGiven || 0);
const oldCreditPick = Number(c?.picklistCollection?.creditAmount || c?.picklistCollection?.creditCollection?.totalCreditGiven || 0);

const newCreditTop = oldCreditTop - 6000;
const newCreditPick = oldCreditPick - 6000;

const pickExpected = Number(c?.picklistCollection?.expectedAmount || 0);
const pickCash = Number(c?.picklistCollection?.cashCollection?.totalCash || 0);
const pickCheque = Number(c?.picklistCollection?.chequeAmount || 0);
const pickBillCancel = Number(c?.picklistCollection?.totalBillCancelAmount || c?.picklistCollection?.billCancelAmount || 0); // remains 0 currently
const dailyExpense = Number(c?.commonCollection?.dailyExpenseAmount || c?.dailyExpenseAmount || 0);
const pickVariance = round2(pickExpected - (pickBillCancel + pickCash + pickCheque + newCreditPick + dailyExpense));

const grandExpected = Number(c?.grandTotals?.totalExpected || 0);
const billCancelTop = Number(c.totalBillCancelAmount || 0);
const totalCashCollected = Number(c.totalCashCollected || 0);
const totalChequeCollected = Number(c.totalChequeReceived || 0);
const totalAccountedFor = totalCashCollected + totalChequeCollected + newCreditTop + billCancelTop + dailyExpense;
const grandVariance = round2(grandExpected - totalAccountedFor);
const previousVariance = Number(c.previousVariance || 0);
const cumulativeVariance = round2(previousVariance + grandVariance);

const patch = {
  totalCreditGiven: newCreditTop,
  picklistCollection: {
    ...(c.picklistCollection || {}),
    creditAmount: newCreditPick,
    creditCollection: {
      ...(c.picklistCollection?.creditCollection || {}),
      totalCreditGiven: newCreditPick
    },
    variance: pickVariance
  },
  grandTotals: {
    ...(c.grandTotals || {}),
    totalCreditGiven: newCreditTop,
    variance: grandVariance,
    cumulativeVariance
  },
  updatedAt: new Date()
};

console.log(JSON.stringify({
  id: String(c._id),
  dryRun: DRY_RUN,
  before: {
    totalCreditGiven: oldCreditTop,
    picklistCredit: oldCreditPick,
    pickVariance: c?.picklistCollection?.variance,
    computedPickVarianceFromUIFields: round2(pickExpected - (pickBillCancel + pickCash + pickCheque + oldCreditPick + dailyExpense)),
    grandVariance: c?.grandTotals?.variance
  },
  after: {
    totalCreditGiven: newCreditTop,
    picklistCredit: newCreditPick,
    pickVariance,
    grandVariance,
    cumulativeVariance
  }
}, null, 2));

if (!DRY_RUN) {
  const res = await db.collection('cashcollections').updateOne({ _id: TARGET_ID }, { $set: patch });
  console.log(`updated: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
}

await mongoose.disconnect();
