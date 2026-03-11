/**
 * Fix Negative-Balance Credit Ledger Entries
 * ============================================
 * Finds invoices where total CREDIT_RECEIVED > CREDIT_GIVEN (negative balance).
 *
 * AUTO-FIX LOGIC (only for safe, unambiguous cases):
 *   Pattern: multiple COLLECTION_BIFURCATION entries exist for the same invoice
 *   where exactly one entry has an amount that equals the CREDIT_GIVEN (invoice
 *   amount). The others are spurious — they get deleted.
 *
 * Everything else is REPORTED ONLY so a human can decide.
 *
 * Usage:
 *   node src/scripts/fixNegativeBalanceEntries.js           ← dry run (safe)
 *   node src/scripts/fixNegativeBalanceEntries.js --fix     ← apply safe auto-fixes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const DRY_RUN = !process.argv.includes('--fix');

const creditLedgerSchema = new mongoose.Schema(
  {
    customerName:    { type: String },
    customerId:      { type: mongoose.Schema.Types.ObjectId },
    transactionType: { type: String },
    amount:          { type: Number },
    invoiceNumber:   { type: String },
    source:          { type: String },
    collectionId:    { type: mongoose.Schema.Types.ObjectId },
    createdBy:       { type: String },
  },
  { timestamps: true }
);
const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);

function fmt(n) {
  return (n < 0 ? '-' : '') + '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(DRY_RUN ? '🔍 DRY RUN — no changes will be made' : '🔧 LIVE RUN — auto-fix will be applied');
  console.log('─'.repeat(72));

  // Pull all entries (only what we need)
  const allEntries = await CreditLedger.find(
    { invoiceNumber: { $ne: null, $exists: true } },
    { invoiceNumber: 1, transactionType: 1, amount: 1, source: 1, customerName: 1, collectionId: 1, createdAt: 1 }
  ).lean();

  // Group by invoiceNumber
  const byInvoice = {};
  for (const e of allEntries) {
    if (!byInvoice[e.invoiceNumber]) byInvoice[e.invoiceNumber] = [];
    byInvoice[e.invoiceNumber].push(e);
  }

  const toAutoDelete = [];
  const manualReview = [];

  for (const [inv, entries] of Object.entries(byInvoice)) {
    const netBalance = entries.reduce((s, e) => s + e.amount, 0);

    // Only interested in over-credited invoices (net < 0)
    if (netBalance >= 0) continue;

    const creditGivenEntries    = entries.filter(e => e.transactionType === 'CREDIT_GIVEN');
    const creditReceivedEntries = entries.filter(e => e.transactionType === 'CREDIT_RECEIVED');

    const totalGiven    = creditGivenEntries.reduce((s, e) => s + e.amount, 0);
    const totalReceived = creditReceivedEntries.reduce((s, e) => s + e.amount, 0); // negative

    const customerName = entries[0]?.customerName || '?';

    // ─── AUTO-FIX PATTERN ──────────────────────────────────────────────────
    // Multiple COLLECTION_BIFURCATION CREDIT_RECEIVED entries exist.
    // Exactly one of them has |amount| === |totalGiven| (matches invoice amount).
    // The rest are spurious.
    const collBifurcEntries = creditReceivedEntries.filter(e => e.source === 'COLLECTION_BIFURCATION');
    if (collBifurcEntries.length > 1 && creditGivenEntries.length === 1) {
      const invoiceAmt = Math.abs(totalGiven); // CREDIT_GIVEN is positive
      const exactMatch = collBifurcEntries.filter(e => Math.abs(e.amount) === invoiceAmt);
      const spurious   = collBifurcEntries.filter(e => Math.abs(e.amount) !== invoiceAmt);

      if (exactMatch.length === 1 && spurious.length > 0) {
        // Safe to auto-fix
        console.log(`✅ AUTO-FIX  ${inv}  (${customerName})`);
        console.log(`   Invoice amt: ${fmt(totalGiven)}  |  Net balance before fix: ${fmt(netBalance)}`);
        for (const keep of exactMatch) {
          console.log(`   KEEP   [${keep._id}]  ${fmt(keep.amount)}  ${keep.source}  ${new Date(keep.createdAt).toLocaleDateString('en-IN')}`);
        }
        for (const del of spurious) {
          console.log(`   DELETE [${del._id}]  ${fmt(del.amount)}  ${del.source}  ${new Date(del.createdAt).toLocaleDateString('en-IN')}`);
          toAutoDelete.push(del._id);
        }
        console.log('');
        continue;
      }
    }

    // ─── MANUAL REVIEW (cannot safely auto-fix) ────────────────────────────
    manualReview.push({ inv, customerName, totalGiven, totalReceived, netBalance, creditReceivedEntries });
  }

  // ─── Apply auto-fix ───────────────────────────────────────────────────────
  console.log('─'.repeat(72));
  if (toAutoDelete.length > 0) {
    console.log(`Auto-fixable entries to delete: ${toAutoDelete.length}`);
    if (!DRY_RUN) {
      const result = await CreditLedger.deleteMany({ _id: { $in: toAutoDelete } });
      console.log(`✅ Deleted ${result.deletedCount} spurious entries.\n`);
    } else {
      console.log('(DRY RUN — not deleted yet)\n');
    }
  } else {
    console.log('No auto-fixable duplicates found.\n');
  }

  // ─── Manual review report ─────────────────────────────────────────────────
  if (manualReview.length > 0) {
    console.log(`⚠️  ${manualReview.length} invoice(s) have negative balance but require MANUAL REVIEW:`);
    console.log('   (Cannot safely auto-fix — amounts do not match a simple pattern)\n');
    for (const { inv, customerName, totalGiven, totalReceived, netBalance, creditReceivedEntries } of manualReview) {
      console.log(`   📄 ${inv}  (${customerName})`);
      console.log(`      Credit given: ${fmt(totalGiven)}  |  Credit received: ${fmt(totalReceived)}  |  Net: ${fmt(netBalance)}`);
      for (const e of creditReceivedEntries) {
        console.log(`         ${e.transactionType} ${fmt(e.amount)}  source: ${e.source}  date: ${new Date(e.createdAt).toLocaleDateString('en-IN')}  [${e._id}]`);
      }
    }
    console.log('');
  } else {
    console.log('🎉 No remaining negative-balance invoices requiring manual review.');
  }

  if (DRY_RUN && toAutoDelete.length > 0) {
    console.log('Run with --fix to apply the auto-fixes:');
    console.log('   node src/scripts/fixNegativeBalanceEntries.js --fix\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
