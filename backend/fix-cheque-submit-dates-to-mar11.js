/**
 * Fix Cheque Submit Dates → 11 Mar 2026
 * Updates createdAt (Submit Date shown in UI) for the 3 listed cheques.
 *
 * Run:  node fix-cheque-submit-dates-to-mar11.js
 * Add --dry-run to preview without writing.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

// Target: 11 Mar 2026 08:00 IST (02:30 UTC)
const TARGET_DATE = new Date('2026-03-11T02:30:00.000Z');

// Cheque numbers to update
const CHEQUE_NUMBERS = [
  '000217',  // Sandip Lad – HDFC Bank – ₹6,038 – Prashant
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

  console.log('  Cheque #  | Current createdAt             | New createdAt');
  console.log('  ──────────────────────────────────────────────────────────');
  cheques.forEach(c => {
    console.log(
      `  ${c.chequeNumber.padEnd(10)}| ${String(c.createdAt).padEnd(30)}| ${TARGET_DATE.toISOString()}`
    );
  });
  console.log();

  if (DRY_RUN) {
    console.log('Dry run complete. No changes made.');
    await mongoose.disconnect();
    return;
  }

  // ── UPDATE ──────────────────────────────────────────────────────
  const result = await db.collection('chequemanagements').updateMany(
    { chequeNumber: { $in: CHEQUE_NUMBERS } },
    { $set: { createdAt: TARGET_DATE } }
  );

  console.log(`✅ matched=${result.matchedCount}, modified=${result.modifiedCount}`);
  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(err => { console.error(err); process.exit(1); });
