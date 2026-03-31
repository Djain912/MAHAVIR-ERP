import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

import CreditLedger from './src/models/CreditLedger.js';
import CreditManagement from './src/models/CreditManagement.js';

async function fixThackerLedgerFaults() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir_shop';
    console.log('Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('Connected');

    const partyNameRegex = /^THACKER CATERERS$/i;

    // 1) Delete wrong ROMAN STORE advance entry
    const romanDelete = await CreditLedger.deleteMany({
      customerName: partyNameRegex,
      transactionType: 'CREDIT_RECEIVED',
      invoiceNumber: { $in: [null, ''] },
      amount: -26631,
      description: /ROMAN STORE/i
    });

    // 2) Delete duplicate cheque-cleared advance entry for cheque 003513
    const chequeClearDelete = await CreditLedger.deleteMany({
      customerName: partyNameRegex,
      transactionType: 'CREDIT_RECEIVED',
      invoiceNumber: { $in: [null, ''] },
      chequeNumber: '003513',
      description: /Cleared/i
    });

    console.log('CreditLedger deletions:');
    console.log('  ROMAN STORE rows removed:', romanDelete.deletedCount || 0);
    console.log('  Cheque 003513 cleared-advance rows removed:', chequeClearDelete.deletedCount || 0);

    // Also clean embedded CreditManagement transaction history for this party
    const cm = await CreditManagement.findOne({ partyName: partyNameRegex });
    if (cm && Array.isArray(cm.transactions)) {
      const before = cm.transactions.length;

      cm.transactions = cm.transactions.filter((tx) => {
        const remarks = String(tx.remarks || '');
        const isPaymentReceived = tx.transactionType === 'Payment Received';
        const hasInvoice = Boolean(tx.billReference?.billNumber);

        const isRoman = isPaymentReceived && /ROMAN STORE/i.test(remarks) && !hasInvoice;
        const isDupClear003513 =
          isPaymentReceived &&
          /Cheque\s*003513\s*Cleared/i.test(remarks) &&
          !hasInvoice;

        return !(isRoman || isDupClear003513);
      });

      const removed = before - cm.transactions.length;

      // Recompute totals from remaining transactions
      let totalCreditGiven = 0;
      let totalPaymentReceived = 0;
      let lastCreditDate = null;
      let lastPaymentDate = null;

      for (const tx of cm.transactions) {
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

      cm.totalCreditGiven = totalCreditGiven;
      cm.totalPaymentReceived = totalPaymentReceived;
      cm.lastCreditDate = lastCreditDate;
      cm.lastPaymentDate = lastPaymentDate;

      await cm.save();
      console.log('CreditManagement cleanup:');
      console.log('  Transactions removed:', removed);
      console.log('  Recomputed totalCreditGiven:', cm.totalCreditGiven);
      console.log('  Recomputed totalPaymentReceived:', cm.totalPaymentReceived);
      console.log('  Recomputed outstandingBalance:', cm.outstandingBalance);
    } else {
      console.log('CreditManagement record not found for THACKER CATERERS');
    }

    // Quick verify remaining suspicious rows
    const stillRoman = await CreditLedger.countDocuments({
      customerName: partyNameRegex,
      transactionType: 'CREDIT_RECEIVED',
      invoiceNumber: { $in: [null, ''] },
      description: /ROMAN STORE/i
    });

    const stillDup003513 = await CreditLedger.countDocuments({
      customerName: partyNameRegex,
      transactionType: 'CREDIT_RECEIVED',
      invoiceNumber: { $in: [null, ''] },
      chequeNumber: '003513',
      description: /Cleared/i
    });

    console.log('Verification:');
    console.log('  Remaining ROMAN STORE advance rows:', stillRoman);
    console.log('  Remaining cheque 003513 cleared-advance rows:', stillDup003513);

    process.exit(0);
  } catch (error) {
    console.error('Error fixing THACKER ledger faults:', error.message);
    process.exit(1);
  }
}

fixThackerLedgerFaults();
