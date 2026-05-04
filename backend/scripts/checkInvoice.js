import 'dotenv/config';
import mongoose from 'mongoose';
import CreditLedger from '../src/models/CreditLedger.js';
import CreditManagement from '../src/models/CreditManagement.js';

const uri = process.env.MONGODB_URI || process.env.MONGODB_URL || process.env.MONGO_URL;
if (!uri) {
  console.error('No MongoDB URI found in env (MONGODB_URI/MONGODB_URL/MONGO_URL)');
  process.exit(1);
}

async function run() {
  await mongoose.connect(uri, { dbName: process.env.MONGODB_DB || undefined });
  const invoice = 'CS-000601';
  console.log('Searching CreditLedger for invoice:', invoice);
  const ledger = await CreditLedger.find({ invoiceNumber: invoice }).lean();
  console.log('CreditLedger results:', ledger.length);
  ledger.forEach(l => console.log(l.transactionType, l.amount, l.customerName, l.collectionId, l.referenceId));

  console.log('\nSearching CreditManagement transactions referencing invoice or reference...');
  const cms = await CreditManagement.find({ 'transactions.invoiceNumber': invoice }).lean();
  console.log('CreditManagement docs with matching transactions:', cms.length);
  for (const cm of cms) {
    console.log('CM id:', cm._id, 'customer:', cm.customerName, 'outstanding:', cm.outstandingBalance);
    const txs = (cm.transactions || []).filter(t => t.invoiceNumber === invoice || (t.remarks||'').includes(invoice));
    txs.forEach(t => console.log('  tx:', t.transactionType, t.amount, t.referenceId, t.remarks));
  }

  await mongoose.disconnect();
}

run().catch(err => { console.error(err); process.exit(2); });
