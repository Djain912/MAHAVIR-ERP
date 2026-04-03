/**
 * One-time cleanup: remove duplicate CREDIT_GIVEN entries created on Apr 3 2026
 * when admin unlocked and re-saved an Apr 2 2026 settlement.
 *
 * Safe to run multiple times (idempotent).
 * Deletes INV-030426-xxx entries ONLY where the same customer+amount already had
 * an INV-020426-xxx entry from the same collection.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir';

await mongoose.connect(MONGO_URI);
console.log('✅ Connected to MongoDB');

const CreditLedger = mongoose.model('CreditLedger', new mongoose.Schema({}, { strict: false, collection: 'creditledgers' }));

// Find all CREDIT_GIVEN entries from Apr 3 for this customer
const apr3Entries = await CreditLedger.find({
  transactionType: 'CREDIT_GIVEN',
  source: 'COLLECTION_BIFURCATION',
  invoiceNumber: /^INV-030426-/,
  customerName: { $regex: /RSU VIKAS MANDAVKAR WORLI/i }
}).lean();

console.log(`\nFound ${apr3Entries.length} suspicious Apr 3 duplicate entries:`);
apr3Entries.forEach(e => console.log(`  ${e.invoiceNumber}  ₹${e.amount}  ${e.customerName}`));

if (apr3Entries.length === 0) {
  console.log('Nothing to clean up.');
  await mongoose.disconnect();
  process.exit(0);
}

// For each Apr-3 entry, verify there is a corresponding Apr-2 entry with the same
// collectionId + amount. Only delete if the Apr-2 entry exists (safe guard).
const toDelete = [];
for (const entry of apr3Entries) {
  const apr2Counterpart = await CreditLedger.findOne({
    transactionType: 'CREDIT_GIVEN',
    source: 'COLLECTION_BIFURCATION',
    collectionId: entry.collectionId,
    amount: entry.amount,
    invoiceNumber: /^INV-020426-/
  }).lean();

  if (apr2Counterpart) {
    toDelete.push(entry._id);
    console.log(`  ✔ Will delete ${entry.invoiceNumber} (original: ${apr2Counterpart.invoiceNumber})`);
  } else {
    console.log(`  ⏭ Skipping ${entry.invoiceNumber} — no Apr-2 counterpart found (keeping it)`);
  }
}

if (toDelete.length === 0) {
  console.log('\nNo safe deletions found.');
  await mongoose.disconnect();
  process.exit(0);
}

console.log(`\nDeleting ${toDelete.length} duplicate entries...`);
const result = await CreditLedger.deleteMany({ _id: { $in: toDelete } });
console.log(`✅ Deleted ${result.deletedCount} entries.`);

// Also clean up the duplicate CreditManagement summary transactions for those entries
// (the addCreditTransaction calls that happened during the bad re-save)
const CreditManagement = mongoose.model('CreditManagement', new mongoose.Schema({}, { strict: false, collection: 'creditmanagements' }));
const collectionIds = [...new Set(apr3Entries.map(e => e.collectionId?.toString()).filter(Boolean))];

for (const colId of collectionIds) {
  // Count existing COLLECTION_BIFURCATION credit-given transactions in CreditManagement that
  // belong to this collection. We only want to remove the extras added by the bad re-save.
  // Since the bad re-save added N duplicates and the original save also added N,
  // the safe approach is to pull ALL for this collection and let the ongoing app logic
  // (which always re-creates CreditManagement from scratch on save) handle it.
  // We simply leave the CreditManagement totals — they will self-correct on the next
  // legitimate save of the settlement.
  console.log(`ℹ️  Collection ${colId}: CreditManagement totals will be corrected on next save.`);
}

console.log('\n✅ Cleanup complete. Restart the backend server to apply the code fix.');
await mongoose.disconnect();
