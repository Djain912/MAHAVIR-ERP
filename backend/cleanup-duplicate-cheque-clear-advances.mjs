import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

async function run() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    const partiesRegex = [/^KOBE SIZZLER$/i, /^THACKER CATERERS$/i];

    for (const partyRegex of partiesRegex) {
      const partyName = partyRegex.toString();

      const suspiciousCm = await CreditManagement.findOne({ partyName: partyRegex });
      if (!suspiciousCm || !Array.isArray(suspiciousCm.transactions)) {
        console.log(`No CreditManagement record for ${partyName}`);
        continue;
      }

      const beforeLen = suspiciousCm.transactions.length;

      // Remove Payment Received entries that are clear-time duplicates without invoice ref
      suspiciousCm.transactions = suspiciousCm.transactions.filter((tx) => {
        const txType = String(tx.transactionType || '');
        const remarks = String(tx.remarks || '');
        const hasInvoice = Boolean(tx.billReference?.billNumber);

        const isClearDuplicate =
          txType === 'Payment Received' &&
          /Cheque\s+\d+\s+Cleared\s*-\s*Credit\s*Recovery\s*Payment/i.test(remarks) &&
          !hasInvoice;

        return !isClearDuplicate;
      });

      const removed = beforeLen - suspiciousCm.transactions.length;

      if (removed > 0) {
        // Recompute totals
        let totalCreditGiven = 0;
        let totalPaymentReceived = 0;
        let lastCreditDate = null;
        let lastPaymentDate = null;

        for (const tx of suspiciousCm.transactions) {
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

        suspiciousCm.totalCreditGiven = totalCreditGiven;
        suspiciousCm.totalPaymentReceived = totalPaymentReceived;
        suspiciousCm.lastCreditDate = lastCreditDate;
        suspiciousCm.lastPaymentDate = lastPaymentDate;

        await suspiciousCm.save();
      }

      console.log(`${partyName} -> CM removed: ${removed}`);

      // CreditLedger should usually not have these rows, but cleanup just in case
      const ledgerDelete = await CreditLedger.deleteMany({
        customerName: partyRegex,
        transactionType: 'CREDIT_RECEIVED',
        invoiceNumber: { $in: [null, ''] },
        description: /Cheque\s+\d+\s+Cleared\s*-/i
      });
      console.log(`${partyName} -> Ledger removed: ${ledgerDelete.deletedCount || 0}`);
    }

    console.log('Cleanup completed');
    process.exit(0);
  } catch (error) {
    console.error('Cleanup failed:', error.message);
    process.exit(1);
  }
}

run();
