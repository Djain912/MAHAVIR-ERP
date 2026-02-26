/**
 * Debug: find CreditLedger entries related to CS-000008 and CS-000007
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

async function run() {
  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;

  // Find all CreditLedger entries mentioning CS-000008 or CS-000007
  const entries = await db.collection('creditledgers').find({
    $or: [
      { invoiceNumber: { $in: ['CS-000007', 'CS-000008'] } },
      { description: { $regex: 'CS-000007|CS-000008', $options: 'i' } }
    ]
  }).toArray();

  console.log(`\nCreditLedger entries for CS-000007/CS-000008: ${entries.length}`);
  entries.forEach(e => {
    console.log(JSON.stringify({
      _id: e._id,
      customerId: e.customerId,
      customerType: e.customerType,
      transactionType: e.transactionType,
      invoiceNumber: e.invoiceNumber,
      description: e.description?.substring(0, 80),
      amount: e.amount
    }, null, 2));
  });

  // Also dump CreditManagement for affected parties
  const parties = await db.collection('creditmanagements').find({
    partyId: { $in: [
      new mongoose.Types.ObjectId('695f512b23759ca953d7bff7'),
      new mongoose.Types.ObjectId('69636b5fa476c4c18443e090')
    ]}
  }).toArray();

  console.log(`\nCreditManagement records: ${parties.length}`);
  parties.forEach(p => {
    console.log(JSON.stringify({
      _id: p._id, partyId: p.partyId, partyName: p.partyName,
      totalCreditGiven: p.totalCreditGiven, totalPaymentReceived: p.totalPaymentReceived,
      outstandingBalance: p.outstandingBalance,
      txCount: p.transactions?.length,
      lastFewTx: p.transactions?.slice(-3).map(t => ({ type: t.transactionType, amount: t.amount, ref: t.orderReference }))
    }, null, 2));
  });

  // Find the CounterSaleCustomer for CS-000008 to get actual partyId
  const csCust = await db.collection('countersalecustomers').findOne({ name: 'Tushar Jain' });
  console.log('\nCounterSaleCustomer Tushar Jain:', JSON.stringify(csCust, null, 2));

  await mongoose.disconnect();
}
run().catch(e => { console.error(e); process.exit(1); });
