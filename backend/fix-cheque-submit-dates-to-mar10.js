/**
 * Fix Cheque Submit Dates: Change 11 Mar 2026 → 10 Mar 2026
 * Updates createdAt (Submit Date shown in UI) for the 7 listed cheques.
 *
 * Run:  node fix-cheque-submit-dates-to-mar10.js
 * Add --dry-run to preview without writing.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

// Target: 10 Mar 2026 08:00 IST (02:30 UTC)
const TARGET_DATE = new Date('2026-03-10T02:30:00.000Z');

// Cheque numbers to update
const CHEQUE_NUMBERS = [
  '721392',  // SHREE KRISHNA FAST – Indian Overseas Bank – ₹6,102 – Imran Khan
  '243618',  // Shree Bikaner – The National Co-Op Bank – ₹6,430 – Imran Khan
  '035720',  // Hayaat Plus Medical – Kotak Mahindra Bank – ₹3,660 – Sonu Punjab
  '057271',  // GRAND STAR PLUS MEDICAL – Kotak Mahindra Bank – ₹9,277 – Sonu Punjab
  '031962',  // GRAND STAR PLUS MEDICAL – Kotak Mahindra Bank – ₹4,530 – Sonu Punjab
  '034989',  // Welcome Super – Kotak Mahindra Bank – ₹6,674 – Sonu Punjab
  '000970',  // Radha Medical – Kotak Mahindra Bank – ₹8,757 – Sonu Punjab
];

async function main() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!MONGO_URI) throw new Error('MONGODB_URI not set in .env');

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  console.log('Connected to MongoDB.\n');
  console.log(DRY_RUN ? '=== DRY RUN – no writes ===\n' : '=== LIVE RUN – changes will be saved ===\n');

  // ── AUDIT ──────────────────────────────────────────────────────
  const cheques = await db.collection('chequemanagements').find(
    { chequeNumber: { $in: CHEQUE_NUMBERS } }
  ).sort({ chequeNumber: 1 }).toArray();

  const foundNums = new Set(cheques.map(c => c.chequeNumber));
  const missing = CHEQUE_NUMBERS.filter(n => !foundNums.has(n));

  console.log(`Found ${cheques.length}/${CHEQUE_NUMBERS.length} cheques.\n`);

  if (missing.length > 0) {
    console.log('⚠️  NOT FOUND:');
    missing.forEach(n => console.log(`   · ${n}`));
    console.log();
  }

  console.log('  Cheque #  | Retailer                      | Amount   | Current createdAt            | Status');
  console.log('  ─────────────────────────────────────────────────────────────────────────────────────────────');
  cheques.forEach(c => {
    const num    = (c.chequeNumber || '').padEnd(10);
    const name   = (c.retailerName || '').padEnd(30);
    const amt    = ('₹' + (c.amount || 0).toLocaleString('en-IN')).padEnd(10);
    const date   = c.createdAt ? new Date(c.createdAt).toISOString() : 'N/A';
    const status = c.status || '';
    console.log(`  ${num}| ${name}| ${amt}| ${date} | ${status}`);
  });

  if (DRY_RUN) {
    console.log('\n[DRY RUN] No changes written. Re-run without --dry-run to apply.\n');
  } else {
    console.log('\n── UPDATING createdAt → 10 Mar 2026 08:00 IST ──');
    const ids = cheques.map(c => c._id);
    const result = await db.collection('chequemanagements').updateMany(
      { _id: { $in: ids } },
      { $set: { createdAt: TARGET_DATE } }
    );
    console.log(`  ✅ matched=${result.matchedCount}, modified=${result.modifiedCount}`);
    console.log(`\n✅ Done. Submit date updated to ${TARGET_DATE.toISOString()} (10 Mar 2026 IST)\n`);
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
