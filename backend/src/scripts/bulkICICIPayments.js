/**
 * Bulk ICICI GPay Credit Received Entries
 * =========================================
 * Creates CREDIT_RECEIVED ledger entries for payments received via
 * ICICI 4433 GPay on 09.03.2026 (and one on 08-09.03.2026).
 *
 * Logic for each entry:
 *   1. Look up the CREDIT_GIVEN entry for that invoiceNumber → get customerId, customerType, customerName
 *   2. Skip if a CREDIT_RECEIVED entry already exists for that invoiceNumber (dedup guard)
 *   3. Create CREDIT_RECEIVED with paymentMode='ICICI', source='MANUAL_ADJUSTMENT', transactionDate=bankDate
 *
 * Usage:
 *   node src/scripts/bulkICICIPayments.js          ← dry run (safe, shows what will be created)
 *   node src/scripts/bulkICICIPayments.js --apply  ← actually create entries
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const APPLY = process.argv.includes('--apply');

// ─── Payments to process ─────────────────────────────────────────────────────
// Format: { invoiceNumber, amount, bankDate (YYYY-MM-DD), note }
const PAYMENTS = [
  { invoiceNumber: 'R15INV2600023',         amount: 4777,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600641',         amount: 2466,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600643',         amount: 5756,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'R09INV2600047',         amount: 25123, bankDate: '2026-03-09', note: 'KIRAN COLDRING' },
  { invoiceNumber: 'P03INV2600690',         amount: 4280,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600727',         amount: 2611,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'P03INV2600805',         amount: 3625,  bankDate: '2026-03-09', note: 'Prabhakar Tea House' },
  { invoiceNumber: 'IMPORT-86-20260219-4584', amount: 4584, bankDate: '2026-03-09', note: 'Mahalaxmi Food' },
  { invoiceNumber: 'INV-030326-012',        amount: 3075,  bankDate: '2026-03-09', note: 'STALL 26' },
  { invoiceNumber: 'R05INV2600815',         amount: 2357,  bankDate: '2026-03-09', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'INV-050326-034',        amount: 505,   bankDate: '2026-03-09', note: 'STALL 26' },
  { invoiceNumber: 'R05INV2600827',         amount: 2323,  bankDate: '2026-03-09', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'INV-060326-014',        amount: 3210,  bankDate: '2026-03-09', note: 'Siddhivinayak' },
  { invoiceNumber: 'R05INV2600845',         amount: 3327,  bankDate: '2026-03-09', note: 'Shivneri Zunka Bhakar' },
  { invoiceNumber: 'INV-080326-036',        amount: 1610,  bankDate: '2026-03-09', note: 'Siddhivinayak' },
  { invoiceNumber: 'INV-080326-030',        amount: 2120,  bankDate: '2026-03-09', note: 'Stall 26' },
  { invoiceNumber: 'P03INV2601340',         amount: 2521,  bankDate: '2026-03-09', note: 'Jyoti Coldrink' },
  { invoiceNumber: 'INV-090326-001',        amount: 11140, bankDate: '2026-03-09', note: 'SANJAY' },
  { invoiceNumber: 'INV-100326-015',        amount: 2440,  bankDate: '2026-03-09', note: 'Siddhivinayak' },
  // "SONU BHAI GPAY 7402" — no invoice number supplied; skipped below
  { invoiceNumber: null,                    amount: 7402,  bankDate: '2026-03-09', note: 'SONU BHAI — NO INVOICE NUMBER (manual lookup needed)' },
  { invoiceNumber: 'INV-090326-033',        amount: 5680,  bankDate: '2026-03-09', note: 'HARI OM' },
  { invoiceNumber: 'INV-090326-034',        amount: 2084,  bankDate: '2026-03-09', note: 'SAI NATH' },
  { invoiceNumber: 'INV-090326-035',        amount: 1000,  bankDate: '2026-03-09', note: 'NATIONAL' },
  { invoiceNumber: 'INV-090326-036',        amount: 2520,  bankDate: '2026-03-09', note: 'CHETAN' },
  { invoiceNumber: 'INV-090326-037',        amount: 1361,  bankDate: '2026-03-09', note: 'GANESH STALL' },
  { invoiceNumber: 'INV-090326-038',        amount: 830,   bankDate: '2026-03-09', note: 'JYOTSNA' },
  { invoiceNumber: 'INV-090326-039',        amount: 1878,  bankDate: '2026-03-09', note: 'MAHARASHTRA' },
  { invoiceNumber: 'INV-090326-040',        amount: 1381,  bankDate: '2026-03-09', note: 'ASIAN' },
  { invoiceNumber: 'INV-090326-041',        amount: 3107,  bankDate: '2026-03-09', note: 'SAI CHAINICE' },
  { invoiceNumber: 'INV-090326-042',        amount: 1000,  bankDate: '2026-03-09', note: 'CAMP' },
  { invoiceNumber: 'INV-100326-016',        amount: 5535,  bankDate: '2026-03-09', note: 'Musa Online GPAY' },
  { invoiceNumber: 'INV-100326-017',        amount: 11364, bankDate: '2026-03-09', note: 'Musa Online GPAY' },
  { invoiceNumber: 'INV-100326-018',        amount: 6294,  bankDate: '2026-03-09', note: 'Musa Online GPAY' },
  { invoiceNumber: 'INV-100326-019',        amount: 4300,  bankDate: '2026-03-09', note: 'Musa Online GPAY' },
  { invoiceNumber: 'INV-100326-020',        amount: 1316,  bankDate: '2026-03-09', note: 'Musa Online GPAY' },
  { invoiceNumber: 'INV-100326-007',        amount: 1757,  bankDate: '2026-03-09', note: 'VANITA STORE' },
  { invoiceNumber: 'INV-100326-008',        amount: 1978,  bankDate: '2026-03-09', note: 'MANCH AND SHIP' },
  { invoiceNumber: 'INV-100326-009',        amount: 728,   bankDate: '2026-03-09', note: 'AAREY' },
  { invoiceNumber: 'INV-100326-031',        amount: 4388,  bankDate: '2026-03-09', note: 'MODERN LUNCH' },
  { invoiceNumber: 'INV-100326-032',        amount: 3520,  bankDate: '2026-03-09', note: 'MEENA GAUSIYA' },
  { invoiceNumber: 'INV-100326-033',        amount: 587,   bankDate: '2026-03-09', note: 'Sonu K' },
  { invoiceNumber: 'INV-100326-005',        amount: 4671,  bankDate: '2026-03-09', note: 'CHAUDHARI' },
  { invoiceNumber: 'INV-100326-036',        amount: 2120,  bankDate: '2026-03-09', note: 'STALL 5' },
  { invoiceNumber: 'INV-100326-037',        amount: 8118,  bankDate: '2026-03-09', note: 'SHAILESH' },
];

// ─── Inline schema ─────────────────────────────────────────────────────────────
const creditLedgerSchema = new mongoose.Schema(
  {
    customerId:      { type: mongoose.Schema.Types.ObjectId },
    customerName:    { type: String },
    customerType:    { type: String },
    transactionType: { type: String },
    amount:          { type: Number },
    invoiceNumber:   { type: String },
    invoiceDate:     { type: Date },
    paymentMode:     { type: String },
    source:          { type: String },
    managerName:     { type: String },
    runningBalance:  { type: Number, default: 0 },
    previousBalance: { type: Number, default: 0 },
    description:     { type: String },
    transactionDate: { type: Date, default: null },
    createdBy:       { type: String },
  },
  { timestamps: true }
);

creditLedgerSchema.statics.getCurrentBalance = async function (customerId) {
  const last = await this.findOne({ customerId }, { runningBalance: 1 }).sort({ createdAt: -1 }).lean();
  return last ? last.runningBalance : 0;
};

const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmt(n) {
  return '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '🔧 APPLY MODE — entries will be CREATED' : '🔍 DRY RUN — no changes will be made');
  console.log('─'.repeat(72));

  let created = 0, skipped = 0, errors = 0;

  for (const p of PAYMENTS) {
    if (!p.invoiceNumber) {
      console.log(`⏭️  SKIP  ${p.note}  ${fmt(p.amount)}  — no invoice number provided`);
      skipped++;
      continue;
    }

    // Step 1: Find CREDIT_GIVEN entry to get customer info
    const givenEntry = await CreditLedger.findOne({
      invoiceNumber: p.invoiceNumber,
      transactionType: 'CREDIT_GIVEN',
    }).lean();

    if (!givenEntry) {
      console.log(`❌ NOT FOUND  ${p.invoiceNumber}  (${p.note})  — no CREDIT_GIVEN entry in ledger`);
      errors++;
      continue;
    }

    // Step 2: Dedup guard — skip if CREDIT_RECEIVED already exists for this invoice
    const existing = await CreditLedger.findOne({
      invoiceNumber: p.invoiceNumber,
      transactionType: 'CREDIT_RECEIVED',
    }).lean();

    if (existing) {
      console.log(`⏭️  ALREADY PAID  ${p.invoiceNumber}  (${givenEntry.customerName})  ${fmt(existing.amount)}  via ${existing.source} on ${new Date(existing.createdAt).toLocaleDateString('en-IN')}`);
      skipped++;
      continue;
    }

    // Step 3: Create entry
    const bankDate = new Date(p.bankDate);
    const previousBalance = await CreditLedger.getCurrentBalance(givenEntry.customerId);
    const runningBalance = previousBalance + (-p.amount); // negative = payment received

    if (APPLY) {
      try {
        await CreditLedger.create({
          customerId:      givenEntry.customerId,
          customerName:    givenEntry.customerName,
          customerType:    givenEntry.customerType,
          transactionType: 'CREDIT_RECEIVED',
          amount:          -p.amount,
          invoiceNumber:   p.invoiceNumber,
          invoiceDate:     givenEntry.invoiceDate,
          paymentMode:     'ICICI',
          source:          'MANUAL_ADJUSTMENT',
          managerName:     givenEntry.managerName || '',
          runningBalance,
          previousBalance,
          description:     `ICICI 4433 GPay — ${p.note}`,
          transactionDate: bankDate,
          createdAt:       bankDate,
        });
        console.log(`✅ CREATED  ${p.invoiceNumber}  (${givenEntry.customerName})  ${fmt(p.amount)}  txnDate=${p.bankDate}`);
        created++;
      } catch (err) {
        console.log(`❌ ERROR    ${p.invoiceNumber}  — ${err.message}`);
        errors++;
      }
    } else {
      console.log(`🔍 WILL CREATE  ${p.invoiceNumber}  (${givenEntry.customerName} / ${givenEntry.customerType})  ${fmt(p.amount)}  txnDate=${p.bankDate}`);
      created++;
    }
  }

  console.log('─'.repeat(72));
  console.log(`Summary: ${created} ${APPLY ? 'created' : 'to create'} | ${skipped} skipped | ${errors} errors/not-found`);

  if (!APPLY) {
    console.log('\nRun with --apply to create the entries:');
    console.log('  node src/scripts/bulkICICIPayments.js --apply\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
