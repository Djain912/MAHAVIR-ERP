/**
 * Cleanup script:
 * Removes wrong party-credit/ledger entries that were created from
 * Driver Settlement -> Cheque Allocations -> Direct Collection cheques.
 *
 * What it does:
 * 1) Finds cheques with source='Direct Collection' and createdFrom='Cash Collection Auto-Sync'
 * 2) Deletes CreditLedger entries linked to those chequeIds
 * 3) Removes matching CreditManagement.transactions linked to those chequeIds
 * 4) Recalculates CreditManagement totals from remaining transactions
 *
 * Run:
 *   node scripts/cleanup-direct-collection-credit-entries.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

import ChequeManagement from '../src/models/ChequeManagement.js';
import CreditLedger from '../src/models/CreditLedger.js';
import CreditManagement from '../src/models/CreditManagement.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir-erp';

const normalizeTxType = (value) => {
  if (!value || typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase().replace(/[_\s]+/g, '_');
  if (normalized === 'credit_given') return 'Credit Given';
  if (normalized === 'payment_received' || normalized === 'credit_received') return 'Payment Received';
  if (normalized === 'credit_adjustment') return 'Credit Adjustment';
  if (normalized === 'discount_given') return 'Discount Given';
  if (normalized === 'bill_cancelled') return 'bill_cancelled';
  return value;
};

const recalculateCreditManagement = (doc) => {
  const txs = Array.isArray(doc.transactions) ? doc.transactions : [];

  let totalCreditGiven = 0;
  let totalPaymentReceived = 0;
  let lastCreditDate = null;
  let lastPaymentDate = null;

  for (const tx of txs) {
    const txType = normalizeTxType(tx.transactionType);
    const amount = Number(tx.amount || 0);
    const txDate = tx.date ? new Date(tx.date) : null;

    if (txType === 'Credit Given') {
      totalCreditGiven += amount;
      if (txDate && (!lastCreditDate || txDate > lastCreditDate)) lastCreditDate = txDate;
    } else if (txType === 'Payment Received') {
      totalPaymentReceived += amount;
      if (txDate && (!lastPaymentDate || txDate > lastPaymentDate)) lastPaymentDate = txDate;
    } else if (txType === 'Credit Adjustment') {
      totalCreditGiven += amount;
    } else if (txType === 'bill_cancelled' || txType === 'Bill Cancelled') {
      totalPaymentReceived += amount;
      if (txDate && (!lastPaymentDate || txDate > lastPaymentDate)) lastPaymentDate = txDate;
    }
  }

  doc.totalCreditGiven = totalCreditGiven;
  doc.totalPaymentReceived = totalPaymentReceived;
  doc.lastCreditDate = lastCreditDate;
  doc.lastPaymentDate = lastPaymentDate;
};

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to DB');

  try {
    const directCollectionCheques = await ChequeManagement.find({
      source: 'Direct Collection',
      createdFrom: 'Cash Collection Auto-Sync'
    }).select('_id chequeNumber retailerName amount').lean();

    if (directCollectionCheques.length === 0) {
      console.log('No direct-collection settlement cheques found. Nothing to clean.');
      return;
    }

    const chequeIds = directCollectionCheques.map(c => c._id);
    const chequeIdSet = new Set(chequeIds.map(id => id.toString()));

    console.log(`Found ${directCollectionCheques.length} settlement direct-collection cheques`);

    const deletedLedger = await CreditLedger.deleteMany({
      chequeId: { $in: chequeIds }
    });

    console.log(`Deleted ${deletedLedger.deletedCount} CreditLedger entries`);

    const affectedCM = await CreditManagement.find({
      'transactions.chequeId': { $in: chequeIds }
    });

    let updatedCMDocs = 0;
    let removedCMTransactions = 0;

    for (const cmDoc of affectedCM) {
      const before = cmDoc.transactions.length;
      cmDoc.transactions = cmDoc.transactions.filter(tx => {
        if (!tx.chequeId) return true;
        return !chequeIdSet.has(tx.chequeId.toString());
      });
      const after = cmDoc.transactions.length;

      if (after !== before) {
        removedCMTransactions += (before - after);
        recalculateCreditManagement(cmDoc);
        await cmDoc.save();
        updatedCMDocs += 1;
      }
    }

    console.log(`Removed ${removedCMTransactions} CreditManagement transactions from ${updatedCMDocs} records`);
    console.log('Cleanup complete');
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected');
  }
}

run().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
