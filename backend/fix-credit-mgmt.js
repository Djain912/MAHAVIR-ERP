/**
 * Precise cleanup script for stale CreditManagement data from deleted orders.
 * 
 * DARSHANJAIN (partyId: 695f512b23759ca953d7bff7):
 *   - Remove tx: "Credit Given 23450" (CS-000007) and "bill_cancelled 23450"
 *   - Recalculate totals: totalCreditGiven=1000, totalPaymentReceived=1000, outstanding=0
 *
 * TUSHAR JAIN (partyId: 69636b5fa476c4c18443e090):
 *   - Remove tx: "Credit Given 12340" (CS-000008)
 *   - Totals stay at 0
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

  // ── 1. Fix DARSHANJAIN ──────────────────────────────────────────────────────
  {
    const rec = await db.collection('creditmanagements').findOne({
      partyId: new mongoose.Types.ObjectId('695f512b23759ca953d7bff7')
    });

    if (!rec) { console.log('DARSHANJAIN record not found'); }
    else {
      // Keep only transactions NOT related to CS-000007
      const cleanTx = rec.transactions.filter(t =>
        !t.remarks?.includes('CS-000007') && t.transactionType !== 'bill_cancelled'
      );

      // Recalculate totals from remaining transactions
      const totalCreditGiven = cleanTx
        .filter(t => t.transactionType === 'Credit Given')
        .reduce((s, t) => s + (t.amount || 0), 0);

      const totalPaymentReceived = cleanTx
        .filter(t => t.transactionType === 'Payment Received')
        .reduce((s, t) => s + (t.amount || 0), 0);

      const outstandingBalance = totalCreditGiven - totalPaymentReceived;

      console.log('\nDARSHANJAIN fix:');
      console.log(`  Transactions: ${rec.transactions.length} → ${cleanTx.length}`);
      console.log(`  totalCreditGiven: ${rec.totalCreditGiven} → ${totalCreditGiven}`);
      console.log(`  totalPaymentReceived: ${rec.totalPaymentReceived} → ${totalPaymentReceived}`);
      console.log(`  outstandingBalance: ${rec.outstandingBalance} → ${outstandingBalance}`);

      await db.collection('creditmanagements').updateOne(
        { _id: rec._id },
        {
          $set: {
            transactions: cleanTx,
            totalCreditGiven,
            totalPaymentReceived,
            outstandingBalance
          }
        }
      );
      console.log('  ✅ DARSHANJAIN updated');
    }
  }

  // ── 2. Fix TUSHAR JAIN ──────────────────────────────────────────────────────
  {
    const rec = await db.collection('creditmanagements').findOne({
      partyId: new mongoose.Types.ObjectId('69636b5fa476c4c18443e090')
    });

    if (!rec) { console.log('\nTUSHAR JAIN record not found'); }
    else {
      const cleanTx = rec.transactions.filter(t => !t.remarks?.includes('CS-000008'));

      const totalCreditGiven = cleanTx
        .filter(t => t.transactionType === 'Credit Given')
        .reduce((s, t) => s + (t.amount || 0), 0);

      const totalPaymentReceived = cleanTx
        .filter(t => t.transactionType === 'Payment Received')
        .reduce((s, t) => s + (t.amount || 0), 0);

      const outstandingBalance = totalCreditGiven - totalPaymentReceived;

      console.log('\nTUSHAR JAIN fix:');
      console.log(`  Transactions: ${rec.transactions.length} → ${cleanTx.length}`);
      console.log(`  totalCreditGiven: ${rec.totalCreditGiven} → ${totalCreditGiven}`);
      console.log(`  totalPaymentReceived: ${rec.totalPaymentReceived} → ${totalPaymentReceived}`);
      console.log(`  outstandingBalance: ${rec.outstandingBalance} → ${outstandingBalance}`);

      await db.collection('creditmanagements').updateOne(
        { _id: rec._id },
        {
          $set: {
            transactions: cleanTx,
            totalCreditGiven,
            totalPaymentReceived,
            outstandingBalance
          }
        }
      );
      console.log('  ✅ TUSHAR JAIN updated');
    }
  }

  console.log('\n✅ Cleanup complete');
  await mongoose.disconnect();
}
run().catch(e => { console.error(e); process.exit(1); });
