import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CreditManagement from './src/models/CreditManagement.js';

function isDuplicateClearPaymentTx(tx) {
  const txType = String(tx?.transactionType || '').trim();
  const remarks = String(tx?.remarks || '');
  const hasInvoice = Boolean(tx?.billReference?.billNumber);

  return (
    txType === 'Payment Received' &&
    /Cheque\s+\d+\s+Cleared\s*-\s*Credit\s*Recovery\s*Payment/i.test(remarks) &&
    !hasInvoice
  );
}

function recomputeTotals(transactions) {
  let totalCreditGiven = 0;
  let totalPaymentReceived = 0;
  let lastCreditDate = null;
  let lastPaymentDate = null;

  for (const tx of transactions) {
    const txType = String(tx.transactionType || '').trim();
    const amt = Number(tx.amount || 0);
    const txDate = tx.date ? new Date(tx.date) : null;

    if (txType === 'Credit Given') {
      totalCreditGiven += amt;
      if (txDate && (!lastCreditDate || txDate > lastCreditDate)) lastCreditDate = txDate;
    } else if (txType === 'Payment Received' || txType === 'bill_cancelled' || txType === 'Bill Cancelled') {
      totalPaymentReceived += amt;
      if (txDate && (!lastPaymentDate || txDate > lastPaymentDate)) lastPaymentDate = txDate;
    } else if (txType === 'Credit Adjustment') {
      totalCreditGiven += amt;
    }
  }

  return { totalCreditGiven, totalPaymentReceived, lastCreditDate, lastPaymentDate };
}

async function run() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    const all = await CreditManagement.find({}).select('partyName transactions totalCreditGiven totalPaymentReceived').lean(false);

    let touchedRecords = 0;
    let removedTxCount = 0;

    for (const record of all) {
      if (!Array.isArray(record.transactions) || record.transactions.length === 0) continue;

      const before = record.transactions.length;
      record.transactions = record.transactions.filter((tx) => !isDuplicateClearPaymentTx(tx));
      const removed = before - record.transactions.length;

      if (removed > 0) {
        const totals = recomputeTotals(record.transactions);
        record.totalCreditGiven = totals.totalCreditGiven;
        record.totalPaymentReceived = totals.totalPaymentReceived;
        record.lastCreditDate = totals.lastCreditDate;
        record.lastPaymentDate = totals.lastPaymentDate;

        await record.save();

        touchedRecords += 1;
        removedTxCount += removed;
        console.log(`Updated ${record.partyName}: removed ${removed} duplicate clear-payment tx`);
      }
    }

    console.log('---');
    console.log(`Records updated: ${touchedRecords}`);
    console.log(`Duplicate transactions removed: ${removedTxCount}`);
    console.log('Cleanup completed');

    process.exit(0);
  } catch (error) {
    console.error('Cleanup failed:', error.message);
    process.exit(1);
  }
}

run();
