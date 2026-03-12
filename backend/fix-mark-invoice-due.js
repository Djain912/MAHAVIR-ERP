/**
 * Mark invoice P07INV2600936 (Adarsh Dairy, ₹3,245) as DUE
 * by deleting its CREDIT_RECEIVED ledger entry.
 *
 * Run:  node fix-mark-invoice-due.js
 * Add --dry-run to preview without writing.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');
const INVOICE_NUMBER = 'P07INV2600936';

async function main() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  console.log('Connected to MongoDB.\n');
  console.log(DRY_RUN ? '=== DRY RUN – no writes ===\n' : '=== LIVE RUN – changes will be saved ===\n');

  // Show ALL ledger entries for this invoice
  const allEntries = await db.collection('creditledgers').find(
    { invoiceNumber: INVOICE_NUMBER }
  ).sort({ createdAt: 1 }).toArray();

  console.log(`All ledger entries for ${INVOICE_NUMBER}:`);
  console.log('─'.repeat(90));
  allEntries.forEach(e => {
    console.log(`  [${e.transactionType.padEnd(16)}] amount=₹${String(e.amount).padStart(8)}  customer=${e.customerName}  date=${e.createdAt?.toISOString?.()?.slice(0,10) || e.createdAt}  source=${e.source}`);
  });
  console.log();

  // Find CREDIT_RECEIVED entries to delete
  const toDelete = allEntries.filter(e => e.transactionType === 'CREDIT_RECEIVED');

  if (toDelete.length === 0) {
    console.log('⚠️  No CREDIT_RECEIVED entries found — invoice is already outstanding.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found ${toDelete.length} CREDIT_RECEIVED entry(ies) to delete:`);
  toDelete.forEach(e => {
    console.log(`  _id=${e._id}  amount=₹${e.amount}  customer=${e.customerName}  date=${e.createdAt?.toISOString?.()?.slice(0,10) || e.createdAt}`);
  });
  console.log();

  if (DRY_RUN) {
    console.log('Dry run complete. No changes made.');
    await mongoose.disconnect();
    return;
  }

  const ids = toDelete.map(e => e._id);
  const result = await db.collection('creditledgers').deleteMany({ _id: { $in: ids } });
  console.log(`✅ Deleted ${result.deletedCount} CREDIT_RECEIVED entry(ies).`);
  console.log(`Invoice ${INVOICE_NUMBER} is now OUTSTANDING (due).`);

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(err => { console.error(err); process.exit(1); });
