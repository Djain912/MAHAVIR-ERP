/**
 * Debug: show ALL transactions for the two affected parties + full field structure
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

  const parties = await db.collection('creditmanagements').find({
    partyId: { $in: [
      new mongoose.Types.ObjectId('695f512b23759ca953d7bff7'),
      new mongoose.Types.ObjectId('69636b5fa476c4c18443e090')
    ]}
  }).toArray();

  for (const p of parties) {
    console.log(`\n=== ${p.partyName} (partyId: ${p.partyId}) ===`);
    console.log(`totalCreditGiven: ${p.totalCreditGiven} | totalPaymentReceived: ${p.totalPaymentReceived} | outstanding: ${p.outstandingBalance}`);
    console.log('ALL transactions:');
    (p.transactions || []).forEach((t, i) => {
      console.log(`  [${i}]`, JSON.stringify(t));
    });
  }

  // Also look at the CounterSaleOrder records for these two deleted orders
  const orders = await db.collection('countersaleorders').find({
    orderNumber: { $in: ['CS-000007', 'CS-000008'] }
  }).toArray();
  
  console.log('\n\nDeleted orders:');
  orders.forEach(o => {
    console.log(`\n${o.orderNumber} | status:${o.status} | customer:${o.customerId} | total:${o.totalAmount}`);
    console.log('  approvalData:', JSON.stringify(o.creditApprovalData || o.approvalData || 'none'));
  });

  await mongoose.disconnect();
}
run().catch(e => { console.error(e); process.exit(1); });
