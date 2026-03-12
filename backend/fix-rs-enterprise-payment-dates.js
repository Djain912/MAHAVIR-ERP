/**
 * Fix R S Enterprise Union Bank payment dates: 10 Mar 2026 → 6 Mar 2026
 * Updates CREDIT_RECEIVED entries in CreditLedger for all the listed invoices.
 *
 * Run:  node fix-rs-enterprise-payment-dates.js
 * Add --dry-run to preview without writing.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

// Target: 6 Mar 2026 08:00 IST (02:30 UTC)
const TARGET_DATE = new Date('2026-03-06T02:30:00.000Z');

const INVOICE_NUMBERS = [
  'CS-000006',
  'CS-000005',
  'IMPORT-WS-131-20260227-35500',
  'IMPORT-WS-131-20260226-10550',
  'IMPORT-WS-131-20260226-13350',
  'IMPORT-WS-131-20260225-32400',
  'IMPORT-WS-131-20260225-44400',
  'IMPORT-WS-131-20260224-36500',
  'IMPORT-WS-131-20260223-40000',
  'IMPORT-WS-131-20260223-35150',
  'IMPORT-WS-131-20260221-5180',
  'IMPORT-WS-131-20260220-10200',
  'IMPORT-WS-131-20260220-50100',
];

async function main() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  console.log('Connected to MongoDB.\n');
  console.log(DRY_RUN ? '=== DRY RUN – no writes ===\n' : '=== LIVE RUN – changes will be saved ===\n');

  // Find CREDIT_RECEIVED entries for R S Enterprise on these invoices
  // Only entries with transactionDate on 10 Mar 2026 (to avoid touching older payments)
  const march10Start = new Date('2026-03-10T00:00:00.000Z');
  const march10End   = new Date('2026-03-10T23:59:59.999Z');

  const entries = await db.collection('creditledgers').find({
    invoiceNumber: { $in: INVOICE_NUMBERS },
    transactionType: 'CREDIT_RECEIVED',
    customerName: { $regex: /R\s*S\s*(enterprise|enyerprise)?/i },
    transactionDate: { $gte: march10Start, $lte: march10End },
  }).sort({ invoiceNumber: 1, createdAt: 1 }).toArray();

  const foundInvoices = new Set(entries.map(e => e.invoiceNumber));
  const missing = INVOICE_NUMBERS.filter(n => !foundInvoices.has(n));

  console.log(`Found ${entries.length} CREDIT_RECEIVED entries across ${foundInvoices.size}/${INVOICE_NUMBERS.length} invoice numbers.\n`);

  if (missing.length > 0) {
    console.log('⚠️  NOT FOUND:');
    missing.forEach(n => console.log(`   · ${n}`));
    console.log();
  }

  console.log('  Invoice #                          | Amount      | createdAt                    | transactionDate');
  console.log('  ───────────────────────────────────────────────────────────────────────────────────────────────────');
  entries.forEach(e => {
    const inv  = (e.invoiceNumber || '').padEnd(35);
    const amt  = ('₹' + Math.abs(e.amount || 0).toLocaleString('en-IN')).padEnd(13);
    const ca   = e.createdAt ? new Date(e.createdAt).toISOString() : 'N/A';
    const td   = e.transactionDate ? new Date(e.transactionDate).toISOString() : 'null';
    console.log(`  ${inv}| ${amt}| ${ca} | ${td}`);
  });

  if (DRY_RUN) {
    console.log('\n[DRY RUN] No changes written. Re-run without --dry-run to apply.\n');
  } else {
    console.log('\n── UPDATING createdAt + transactionDate → 6 Mar 2026 ──');
    const ids = entries.map(e => e._id);

    const result = await db.collection('creditledgers').updateMany(
      { _id: { $in: ids } },
      { $set: { createdAt: TARGET_DATE, transactionDate: TARGET_DATE } }
    );
    console.log(`  ✅ matched=${result.matchedCount}, modified=${result.modifiedCount}`);
    console.log(`\n✅ Done. Payment dates updated to ${TARGET_DATE.toISOString()} (6 Mar 2026 IST)\n`);
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
