import mongoose from 'mongoose';
import dotenv from 'dotenv';

import CreditLedger from '../src/models/CreditLedger.js';
import CreditManagement from '../src/models/CreditManagement.js';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir-erp';

async function run() {
  await mongoose.connect(MONGO_URI);

  try {
    const ledgerEntries = await CreditLedger.find({
      chequeNumber: '059548',
      customerName: /mataji stores/i
    }).select('transactionType amount description createdAt').lean();

    console.log(`CREDIT_LEDGER_COUNT ${ledgerEntries.length}`);
    for (const entry of ledgerEntries) {
      console.log('LEDGER', JSON.stringify(entry));
    }

    const cmDocs = await CreditManagement.find({
      partyName: /mataji stores/i
    }).select('partyName transactions').lean();

    let txCount = 0;
    for (const doc of cmDocs) {
      const matches = (doc.transactions || []).filter((tx) => {
        const remarks = String(tx.remarks || '').toLowerCase();
        const chequeIdExists = !!tx.chequeId;
        const hasChequeNoInRemark = remarks.includes('059548');
        const hasBounceRelatedWords = remarks.includes('bounce') || remarks.includes('recovery') || remarks.includes('reversing');
        return chequeIdExists || (hasChequeNoInRemark && hasBounceRelatedWords);
      });

      txCount += matches.length;
      for (const tx of matches) {
        console.log('CREDIT_TX', JSON.stringify({
          partyName: doc.partyName,
          transactionType: tx.transactionType,
          amount: tx.amount,
          remarks: tx.remarks,
          date: tx.date,
          chequeId: tx.chequeId
        }));
      }
    }

    console.log(`CREDIT_MANAGEMENT_MATCHED_TX_COUNT ${txCount}`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
