/**
 * Bulk ICICI GPay Credit Received Entries — Batch 2 (10 Mar 2026)
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments_10mar.js          ← dry run
 *   node src/scripts/bulkICICIPayments_10mar.js --apply  ← create entries
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const APPLY = process.argv.includes('--apply');

// ─── Payments ─────────────────────────────────────────────────────────────────
// allowMultiple: true  → invoice may already have a prior payment; add another entry
const PAYMENTS = [
  { invoiceNumber: 'IMPORT-79-20260224-1949', amount: 1949,  bankDate: '2026-03-10', note: 'KRISHNA PAN' },
  { invoiceNumber: 'P03INV2601153',           amount: 2000,  bankDate: '2026-03-10', note: 'PRAVINA SANKS ICICI portion (₹2,374 cash already received on 7/3/2026)', allowMultiple: true },
  { invoiceNumber: 'INV-100326-038',          amount: 1916,  bankDate: '2026-03-10', note: 'FUSION' },
  { invoiceNumber: 'INV-100326-039',          amount: 1300,  bankDate: '2026-03-10', note: 'OM SAI' },
  { invoiceNumber: 'INV-100326-040',          amount: 6356,  bankDate: '2026-03-10', note: 'GANESH' },
  { invoiceNumber: 'INV-100326-041',          amount: 1000,  bankDate: '2026-03-10', note: 'SAI CHAINEC' },
  { invoiceNumber: 'INV-100326-042',          amount: 4706,  bankDate: '2026-03-10', note: 'SONU STORE' },
  { invoiceNumber: 'INV-100326-043',          amount: 1700,  bankDate: '2026-03-10', note: 'SULTAN' },
  { invoiceNumber: 'INV-100326-044',          amount: 1748,  bankDate: '2026-03-10', note: 'VINOD' },
  { invoiceNumber: 'INV-100326-045',          amount: 2422,  bankDate: '2026-03-10', note: 'GALAXY' },
  { invoiceNumber: 'INV-100326-046',          amount: 10154, bankDate: '2026-03-10', note: 'RAJESH' },
  { invoiceNumber: 'INV-100326-050',          amount: 3500,  bankDate: '2026-03-10', note: 'Sonu MT GPay' },
  { invoiceNumber: 'INV-100326-051',          amount: 12800, bankDate: '2026-03-10', note: 'Sonu MT GPay' },
  { invoiceNumber: 'INV-100326-056',          amount: 1754,  bankDate: '2026-03-10', note: 'RAJ SWEETS' },
  { invoiceNumber: 'INV-100326-057',          amount: 735,   bankDate: '2026-03-10', note: 'MUNCH AND SHIP' },
  { invoiceNumber: 'INV-100326-058',          amount: 1905,  bankDate: '2026-03-10', note: 'RAJ KIRAN HOTEL' },
  { invoiceNumber: 'INV-100326-059',          amount: 1353,  bankDate: '2026-03-10', note: 'KISHOR PEPAR' },
  { invoiceNumber: 'INV-100326-060',          amount: 5118,  bankDate: '2026-03-10', note: 'IMRAN KHAN' },
  { invoiceNumber: 'INV-100326-065',          amount: 10600, bankDate: '2026-03-10', note: 'MANOJ' },
  { invoiceNumber: 'INV-100326-067',          amount: 1500,  bankDate: '2026-03-10', note: 'ROYAL BAR' },
  { invoiceNumber: 'INV-100326-070',          amount: 5403,  bankDate: '2026-03-10', note: 'Musa Online GPay' },
  { invoiceNumber: 'INV-100326-071',          amount: 356,   bankDate: '2026-03-10', note: 'Musa Online GPay' },
  { invoiceNumber: 'INV-100326-072',          amount: 1279,  bankDate: '2026-03-10', note: 'Musa Online GPay' },
  { invoiceNumber: 'INV-100326-073',          amount: 735,   bankDate: '2026-03-10', note: 'Musa Online GPay' },
  { invoiceNumber: 'INV-110326-003',          amount: 840,   bankDate: '2026-03-10', note: 'STALL 5' },
  { invoiceNumber: 'INV-110326-004',          amount: 2000,  bankDate: '2026-03-10', note: 'STALL 26 (partial — ₹295 balance remains)' }, // partial payment
  { invoiceNumber: 'CS-000120',               amount: 12700, bankDate: '2026-03-10', note: 'Shailesh Driver Counter (remaining balance after ₹80,660)', allowMultiple: true },
  { invoiceNumber: 'INV-110326-008',          amount: 11879, bankDate: '2026-03-10', note: 'SHAILESH' },
];

// ─── Schema ────────────────────────────────────────────────────────────────────
const schema = new mongoose.Schema(
  { customerId: mongoose.Schema.Types.ObjectId, customerName: String, customerType: String,
    transactionType: String, amount: Number, invoiceNumber: String, invoiceDate: Date,
    paymentMode: String, source: String, managerName: String,
    runningBalance: { type: Number, default: 0 }, previousBalance: { type: Number, default: 0 },
    description: String, transactionDate: { type: Date, default: null }, createdBy: String },
  { timestamps: true }
);
schema.statics.getCurrentBalance = async function (id) {
  const last = await this.findOne({ customerId: id }, { runningBalance: 1 }).sort({ createdAt: -1 }).lean();
  return last ? last.runningBalance : 0;
};
const CL = mongoose.model('CreditLedger', schema);

function fmt(n) { return '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '🔧 APPLY MODE — entries will be CREATED' : '🔍 DRY RUN — no changes will be made');
  console.log('─'.repeat(72));

  let created = 0, skipped = 0, errors = 0;

  for (const p of PAYMENTS) {
    // Find CREDIT_GIVEN to get customer details
    const given = await CL.findOne({ invoiceNumber: p.invoiceNumber, transactionType: 'CREDIT_GIVEN' }).lean();
    if (!given) {
      console.log(`❌ NOT FOUND   ${p.invoiceNumber}  (${p.note}) — no CREDIT_GIVEN in ledger`);
      errors++;
      continue;
    }

    // Dedup check — skip unless allowMultiple
    if (!p.allowMultiple) {
      const existing = await CL.findOne({ invoiceNumber: p.invoiceNumber, transactionType: 'CREDIT_RECEIVED' }).lean();
      if (existing) {
        console.log(`⏭️  ALREADY PAID  ${p.invoiceNumber}  (${given.customerName})  ${fmt(existing.amount)}  via ${existing.source}  on ${new Date(existing.createdAt).toLocaleDateString('en-IN')}`);
        skipped++;
        continue;
      }
    }

    const bankDate = new Date(p.bankDate);
    const prev = await CL.getCurrentBalance(given.customerId);
    const running = prev + (-p.amount);

    if (APPLY) {
      try {
        await CL.create({
          customerId: given.customerId, customerName: given.customerName,
          customerType: given.customerType, transactionType: 'CREDIT_RECEIVED',
          amount: -p.amount, invoiceNumber: p.invoiceNumber, invoiceDate: given.invoiceDate,
          paymentMode: 'ICICI', source: 'MANUAL_ADJUSTMENT', managerName: given.managerName || '',
          runningBalance: running, previousBalance: prev,
          description: `ICICI 4433 GPay — ${p.note}`,
          transactionDate: bankDate, createdAt: bankDate,
        });
        console.log(`✅ CREATED  ${p.invoiceNumber}  (${given.customerName})  ${fmt(p.amount)}  txnDate=${p.bankDate}`);
        created++;
      } catch (err) {
        console.log(`❌ ERROR    ${p.invoiceNumber}  — ${err.message}`);
        errors++;
      }
    } else {
      const alreadyHas = await CL.find({ invoiceNumber: p.invoiceNumber, transactionType: 'CREDIT_RECEIVED' }).lean();
      const alreadyPaidTotal = alreadyHas.reduce((s, e) => s + Math.abs(e.amount), 0);
      const note2 = alreadyHas.length > 0 ? `  [+existing ${fmt(alreadyPaidTotal)} already received]` : '';
      console.log(`🔍 WILL CREATE  ${p.invoiceNumber}  (${given.customerName} / ${given.customerType})  ${fmt(p.amount)}  txnDate=${p.bankDate}${note2}`);
      created++;
    }
  }

  console.log('─'.repeat(72));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${errors} errors/not-found`);
  if (!APPLY) {
    console.log('\nRun with --apply to create entries:');
    console.log('  node src/scripts/bulkICICIPayments_10mar.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => { console.error('❌ Failed:', err); process.exit(1); });
