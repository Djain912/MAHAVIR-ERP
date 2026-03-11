/**
 * Fix Duplicate CREDIT_RECEIVED Entries — Targeted Bug Fix
 * ==========================================================
 * ROOT CAUSE:
 *   When a driver settlement collection is unlocked and re-submitted, the
 *   bifurcation service creates a COLLECTION_BIFURCATION credit-received entry
 *   for a counter-sale invoice even though a COUNTER_SALE_BIFURCATION entry
 *   for the same invoice already exists from the first submission.
 *   Result: creditReceivedAmount = 2× invoice amount, balance goes negative.
 *
 * THIS SCRIPT ONLY deletes COLLECTION_BIFURCATION entries where:
 *   1. The same invoiceNumber already has a COUNTER_SALE_BIFURCATION entry
 *   2. The COLLECTION_BIFURCATION amount equals the COUNTER_SALE_BIFURCATION
 *      amount (exact-amount duplicate, NOT a legitimate partial payment)
 *
 * Any other multi-entry pattern (legitimate partial payments, manual
 * adjustments, instalments, etc.) is left untouched.
 *
 * Known affected invoices (11 Mar 2026):
 *   CS-000068, CS-000069, CS-000071, CS-000088, CS-000095, CS-000097,
 *   CS-000098, CS-000099, CS-000100, CS-000102, CS-000118, CS-000119, CS-000120
 *
 * Usage:
 *   node src/scripts/fixDuplicateCreditReceived.js          ← dry run (safe)
 *   node src/scripts/fixDuplicateCreditReceived.js --fix    ← actually delete duplicates
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const DRY_RUN = !process.argv.includes('--fix');

// ─── Inline schema (avoids circular-import issues) ───────────────────────────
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
  return '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(DRY_RUN ? '🔍 DRY RUN — no changes will be made' : '🔧 LIVE RUN — duplicates will be DELETED');
  console.log('─'.repeat(70));

  // Step 1 — Pull all CREDIT_RECEIVED entries (only fields we need)
  const allEntries = await CreditLedger.find(
    { transactionType: 'CREDIT_RECEIVED', invoiceNumber: { $ne: null, $exists: true } },
    { invoiceNumber: 1, amount: 1, source: 1, customerName: 1, collectionId: 1, createdAt: 1 }
  ).lean();

  // Step 2 — Group by invoiceNumber
  const byInvoice = {};
  for (const e of allEntries) {
    if (!byInvoice[e.invoiceNumber]) byInvoice[e.invoiceNumber] = [];
    byInvoice[e.invoiceNumber].push(e);
  }

  // Step 3 — For each invoiceNumber, identify COLLECTION_BIFURCATION entries
  //          whose amount exactly matches a COUNTER_SALE_BIFURCATION amount.
  //          These are the confirmed bug duplicates.
  const toDelete = [];
  let invoicesAffected = 0;

  for (const [inv, entries] of Object.entries(byInvoice)) {
    if (entries.length < 2) continue;

    const counterSaleEntries = entries.filter(e =>
      ['COUNTER_SALE_BIFURCATION', 'COUNTER_SALE_PAYMENT'].includes(e.source)
    );
    const collectionEntries = entries.filter(e => e.source === 'COLLECTION_BIFURCATION');

    if (counterSaleEntries.length === 0 || collectionEntries.length === 0) continue;

    // Build a set of amounts already covered by counter-sale entries
    const counterAmounts = new Set(counterSaleEntries.map(e => e.amount));

    // Find COLLECTION_BIFURCATION entries whose amount matches
    const dupeCollectionEntries = collectionEntries.filter(e => counterAmounts.has(e.amount));

    if (dupeCollectionEntries.length === 0) continue;

    invoicesAffected++;
    const csEntry = counterSaleEntries[0]; // representative CS entry to display

    console.log(`📄 Invoice: ${inv}  (${csEntry.customerName})`);
    console.log(`   COUNTER_SALE entry [${csEntry._id}]  amount: ${fmt(csEntry.amount)}  source: ${csEntry.source}  date: ${new Date(csEntry.createdAt).toLocaleDateString('en-IN')}`);
    for (const d of dupeCollectionEntries) {
      console.log(`   ❌ DELETE [${d._id}]  amount: ${fmt(d.amount)}  source: ${d.source}  date: ${new Date(d.createdAt).toLocaleDateString('en-IN')}`);
      toDelete.push(d._id);
    }
    console.log('');
  }

  console.log('─'.repeat(70));

  if (toDelete.length === 0) {
    console.log('🎉 No duplicate COLLECTION_BIFURCATION entries found. Database is clean.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Invoices affected: ${invoicesAffected}  |  Entries to delete: ${toDelete.length}`);

  if (DRY_RUN) {
    console.log('\n⚠️  DRY RUN complete — no changes made.');
    console.log('   To apply the fix, run:');
    console.log('   node src/scripts/fixDuplicateCreditReceived.js --fix\n');
  } else {
    const result = await CreditLedger.deleteMany({ _id: { $in: toDelete } });
    console.log(`\n✅ Deleted ${result.deletedCount} duplicate COLLECTION_BIFURCATION entries.`);
    console.log('   Credit balances will now recalculate correctly for all affected invoices.\n');
  }

  await mongoose.disconnect();
  console.log('✅ Done.');
}

main().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
