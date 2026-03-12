/**
 * Fix Invoice Dates: Change 11 Mar 2026 → 10 Mar 2026
 * Invoices belong to Sonu Punjab, Shailesh, Choudhary drivers.
 *
 * Updates CreditLedger.createdAt (+ invoiceDate if set) for every
 * entry linked to these 20 invoice numbers.
 * Also updates the matching transaction.date inside CreditManagement.
 *
 * Run:  node fix-invoice-dates-to-mar10.js
 * Add --dry-run flag to only preview without writing.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

// Target date: 10 Mar 2026 at 08:00 IST  (02:30 UTC)
const TARGET_DATE = new Date('2026-03-10T02:30:00.000Z');

const INVOICE_NUMBERS = [
  // Imran Khan – MGR-MAYUR GAVLI-WORLI
  'INV-110326-026',
  'INV-110326-025',
  'INV-110326-024',
  'INV-110326-023',
  'INV-110326-022',
  'INV-110326-021',
  'INV-110326-020',
  'INV-110326-019',
  'INV-110326-018',
  'INV-110326-017',
  'INV-110326-016',
];

async function main() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  console.log('Connected to MongoDB.\n');
  console.log(DRY_RUN ? '=== DRY RUN – no writes will happen ===\n' : '=== LIVE RUN – changes will be saved ===\n');

  // ─────────────────────────────────────────────────────────────
  // 1. AUDIT: Check what exists in creditledgers
  // ─────────────────────────────────────────────────────────────
  console.log('── AUDIT: CreditLedger entries ──');
  const ledgerEntries = await db.collection('creditledgers').find(
    { invoiceNumber: { $in: INVOICE_NUMBERS } }
  ).sort({ invoiceNumber: 1, transactionType: 1 }).toArray();

  const foundInvoices = new Set(ledgerEntries.map(e => e.invoiceNumber));
  const missingInvoices = INVOICE_NUMBERS.filter(inv => !foundInvoices.has(inv));

  console.log(`Found ${ledgerEntries.length} CreditLedger entries across ${foundInvoices.size}/${INVOICE_NUMBERS.length} invoice numbers.`);

  if (missingInvoices.length > 0) {
    console.log('\n⚠️  NOT FOUND in creditledgers:');
    missingInvoices.forEach(inv => console.log(`   · ${inv}`));
  }

  console.log('\n  Invoice #             | Type           | Current createdAt            | Customer');
  console.log('  ─────────────────────────────────────────────────────────────────────────────');
  ledgerEntries.forEach(e => {
    const createdStr = e.createdAt ? new Date(e.createdAt).toISOString() : 'N/A';
    const inv = (e.invoiceNumber || '').padEnd(22);
    const type = (e.transactionType || '').padEnd(16);
    console.log(`  ${inv}| ${type}| ${createdStr} | ${e.customerName || ''}`);
  });

  // ─────────────────────────────────────────────────────────────
  // 2. AUDIT: Check CreditManagement.transactions
  // ─────────────────────────────────────────────────────────────
  console.log('\n── AUDIT: CreditManagement embedded transactions ──');
  const cmDocs = await db.collection('creditmanagements').find(
    { 'transactions.billReference.billNumber': { $in: INVOICE_NUMBERS } }
  ).toArray();

  let totalCmTx = 0;
  cmDocs.forEach(doc => {
    const matching = (doc.transactions || []).filter(tx =>
      INVOICE_NUMBERS.includes(tx.billReference?.billNumber)
    );
    totalCmTx += matching.length;
    matching.forEach(tx => {
      const dateStr = tx.date ? new Date(tx.date).toISOString() : 'N/A';
      console.log(`  [CreditMgmt] ${doc.partyName} | bill=${tx.billReference?.billNumber} | type=${tx.transactionType} | date=${dateStr}`);
    });
  });
  if (totalCmTx === 0) console.log('  (no matching embedded transactions found)');

  // ─────────────────────────────────────────────────────────────
  // 3. UPDATE
  // ─────────────────────────────────────────────────────────────
  if (DRY_RUN) {
    console.log('\n[DRY RUN] Skipping writes. Re-run without --dry-run to apply changes.\n');
  } else {
    console.log('\n── UPDATING CreditLedger entries ──');
    const ledgerIds = ledgerEntries.map(e => e._id);

    const setFields = { createdAt: TARGET_DATE };
    // Also update invoiceDate if the field exists on the document
    const hasInvoiceDateDocs = ledgerEntries.filter(e => e.invoiceDate);
    if (hasInvoiceDateDocs.length > 0) {
      setFields.invoiceDate = TARGET_DATE;
      console.log(`  Will also update invoiceDate for ${hasInvoiceDateDocs.length} entries that have it.`);
    }

    const ledgerResult = await db.collection('creditledgers').updateMany(
      { _id: { $in: ledgerIds } },
      { $set: setFields }
    );
    console.log(`  ✅ CreditLedger: matched=${ledgerResult.matchedCount}, modified=${ledgerResult.modifiedCount}`);

    // Update embedded transactions in CreditManagement
    if (cmDocs.length > 0) {
      console.log('\n── UPDATING CreditManagement embedded transactions ──');
      let cmModified = 0;
      for (const doc of cmDocs) {
        const updatedTx = (doc.transactions || []).map(tx => {
          if (INVOICE_NUMBERS.includes(tx.billReference?.billNumber)) {
            return { ...tx, date: TARGET_DATE };
          }
          return tx;
        });
        await db.collection('creditmanagements').updateOne(
          { _id: doc._id },
          { $set: { transactions: updatedTx } }
        );
        cmModified++;
      }
      console.log(`  ✅ CreditManagement docs updated: ${cmModified}`);
    }

    console.log(`\n✅ Done. All dates updated to ${TARGET_DATE.toISOString()} (10 Mar 2026 IST)\n`);
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
