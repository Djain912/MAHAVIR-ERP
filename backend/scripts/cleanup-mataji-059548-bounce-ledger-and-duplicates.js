/**
 * Targeted cleanup for Mataji Stores cheque 059548.
 *
 * Actions:
 * 1) Remove party-wise CreditLedger and CreditManagement transactions for cheque tree entries.
 * 2) Remove duplicate cash recovery children (keep earliest cash recovery child only).
 * 3) Set re-bounced recovery cheque child outstanding to 0.
 * 4) Create a fresh top-level bounced cheque entry dated 2026-03-24 for next recovery cycle.
 * 5) Recalculate parent cheque recovery totals/outstanding.
 *
 * Run:
 *   node scripts/cleanup-mataji-059548-bounce-ledger-and-duplicates.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

import ChequeManagement from '../src/models/ChequeManagement.js';
import CreditLedger from '../src/models/CreditLedger.js';
import CreditManagement from '../src/models/CreditManagement.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir-erp';

const TARGET_CHEQUE_NUMBER = '059548';
const TARGET_PARTY_NAME_REGEX = /mataji stores/i;
const REBOUNCE_DATE = new Date('2026-03-24T00:00:00.000Z');
const DEFAULT_BOUNCE_FINE = 590;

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

const getChequeTreeIds = async (rootIds) => {
  const allIds = new Set(rootIds.map((id) => id.toString()));
  let frontier = [...rootIds];

  while (frontier.length > 0) {
    const children = await ChequeManagement.find({
      parentChequeId: { $in: frontier }
    })
      .select('_id')
      .lean();

    const newIds = [];
    for (const child of children) {
      const key = child._id.toString();
      if (!allIds.has(key)) {
        allIds.add(key);
        newIds.push(child._id);
      }
    }
    frontier = newIds;
  }

  return Array.from(allIds, (id) => new mongoose.Types.ObjectId(id));
};

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to DB');

  try {
    const rootCheques = await ChequeManagement.find({
      chequeNumber: TARGET_CHEQUE_NUMBER,
      retailerName: TARGET_PARTY_NAME_REGEX,
      isRecoveryCheque: { $ne: true }
    }).lean();

    if (rootCheques.length === 0) {
      console.log('No root cheque found for Mataji Stores and cheque 059548. Nothing to clean.');
      return;
    }

    const rootIds = rootCheques.map((doc) => doc._id);
    const treeIds = await getChequeTreeIds(rootIds);
    const treeIdSet = new Set(treeIds.map((id) => id.toString()));

    console.log(`Root cheques: ${rootCheques.length}`);
    console.log(`Cheque tree size: ${treeIds.length}`);

    // 1) Remove party-wise ledger entries for this cheque tree.
    const deletedLedger = await CreditLedger.deleteMany({
      $or: [
        { chequeId: { $in: treeIds } },
        {
          chequeNumber: TARGET_CHEQUE_NUMBER,
          customerName: TARGET_PARTY_NAME_REGEX,
          description: /bounce|recovery|reversing/i
        }
      ]
    });

    console.log(`Deleted ${deletedLedger.deletedCount} CreditLedger entries`);

    // 2) Remove CreditManagement transactions tied to these cheque ids.
    const affectedCM = await CreditManagement.find({
      $or: [
        { partyName: TARGET_PARTY_NAME_REGEX, 'transactions.chequeId': { $in: treeIds } },
        { partyName: TARGET_PARTY_NAME_REGEX, 'transactions.remarks': /059548/i }
      ]
    });

    let updatedCMDocs = 0;
    let removedCMTransactions = 0;

    for (const cmDoc of affectedCM) {
      const before = cmDoc.transactions.length;
      cmDoc.transactions = cmDoc.transactions.filter((tx) => {
        const txChequeId = tx.chequeId ? tx.chequeId.toString() : null;
        if (txChequeId && treeIdSet.has(txChequeId)) return false;

        const txRemarks = String(tx.remarks || '').toLowerCase();
        const isTargetBounceRecoveryRemark =
          txRemarks.includes('059548') &&
          (txRemarks.includes('bounce') || txRemarks.includes('recovery') || txRemarks.includes('reversing'));

        return !isTargetBounceRecoveryRemark;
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

    // 3) Remove duplicate cash recovery children (keep earliest only) for each root cheque.
    let deletedCashRecoveryChildren = 0;

    for (const root of rootCheques) {
      const cashChildren = await ChequeManagement.find({
        parentChequeId: root._id,
        isRecoveryCheque: true,
        bounceRecoveryMethod: 'Cash'
      })
        .sort({ recoveryDate: 1, createdAt: 1 })
        .lean();

      if (cashChildren.length > 1) {
        const toDelete = cashChildren.slice(1).map((doc) => doc._id);
        const delRes = await ChequeManagement.deleteMany({ _id: { $in: toDelete } });
        deletedCashRecoveryChildren += delRes.deletedCount || 0;
      }

      // 4) Fix bounced recovery-cheque child and spawn fresh top-level bounced entry.
      const bouncedChequeChildren = await ChequeManagement.find({
        parentChequeId: root._id,
        isRecoveryCheque: true,
        bounceRecoveryMethod: 'Cheque',
        chequeNumber: TARGET_CHEQUE_NUMBER,
        status: 'Bounced'
      });

      for (const child of bouncedChequeChildren) {
        child.outstandingAmount = 0;
        child.bounceFine = 0;
        child.totalRecovered = child.recoveryAmount || child.amount || 0;
        await child.save();

        const existingFresh = await ChequeManagement.findOne({
          createdFrom: 'Recovery Cheque Re-Bounce',
          chequeNumber: child.chequeNumber,
          retailerName: child.retailerName,
          parentChequeId: child._id,
          bouncedAt: REBOUNCE_DATE
        }).lean();

        if (!existingFresh) {
          await ChequeManagement.create({
            chequeNumber: child.chequeNumber,
            amount: child.amount,
            depositDate: REBOUNCE_DATE,
            bankName: child.bankName,
            retailerId: child.retailerId,
            wholesalerId: child.wholesalerId,
            retailerName: child.retailerName,
            shopType: child.shopType,
            driverId: child.driverId,
            collectionId: child.collectionId,
            source: 'Manual Entry',
            autoCreated: true,
            createdFrom: 'Recovery Cheque Re-Bounce',
            status: 'Bounced',
            bouncedAt: REBOUNCE_DATE,
            bounceReason: child.bounceReason || 'Recovery cheque bounced again',
            bounceFine: Number(child.bounceFine || root.bounceFine || DEFAULT_BOUNCE_FINE),
            totalRecovered: 0,
            outstandingAmount: Number(child.amount || 0) + Number(child.bounceFine || root.bounceFine || DEFAULT_BOUNCE_FINE),
            parentChequeId: child._id,
            isRecoveryCheque: false,
            remarks: `Auto-created from historical re-bounced recovery cheque ${child.chequeNumber}`
          });
        }
      }

      // 5) Recalculate parent totals after duplicate deletion.
      // If re-bounce cycle exists, close old parent cycle at outstanding 0.
      const hasRebounceCycle = await ChequeManagement.exists({
        parentChequeId: { $in: await ChequeManagement.find({ parentChequeId: root._id, isRecoveryCheque: true, bounceRecoveryMethod: 'Cheque' }).distinct('_id') },
        createdFrom: 'Recovery Cheque Re-Bounce'
      });

      if (hasRebounceCycle) {
        const fine = Number(root.bounceFine || DEFAULT_BOUNCE_FINE);
        const closedRecovered = Number(root.amount || 0) + fine;

        await ChequeManagement.findByIdAndUpdate(root._id, {
          $set: {
            totalRecovered: closedRecovered,
            outstandingAmount: 0,
            status: 'Bounced'
          }
        });
      } else {
        const remainingChildren = await ChequeManagement.find({ parentChequeId: root._id }).lean();
        const recovered = remainingChildren
          .filter((c) => c.status === 'Cleared')
          .reduce((sum, c) => sum + Number(c.recoveryAmount || c.amount || 0), 0);

        const fine = Number(root.bounceFine || DEFAULT_BOUNCE_FINE);
        const parentOutstanding = Math.max(0, Number(root.amount || 0) + fine - recovered);

        await ChequeManagement.findByIdAndUpdate(root._id, {
          $set: {
            totalRecovered: recovered,
            outstandingAmount: parentOutstanding,
            status: parentOutstanding > 0 ? 'Bounced' : 'Cleared'
          }
        });
      }
    }

    console.log(`Deleted ${deletedCashRecoveryChildren} duplicate cash recovery child cheques`);
    console.log('Targeted cleanup complete');
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected');
  }
}

run().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
