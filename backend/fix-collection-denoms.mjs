/**
 * Verify: spot-check backfilled managerName values
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '.env') });
await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
const db = mongoose.connection.db;

const samples = await db.collection('creditledgers')
  .find({ managerName: { $exists: true, $ne: '' } },
    { projection: { customerName: 1, invoiceNumber: 1, managerName: 1, transactionType: 1 } })
  .limit(5).toArray();

samples.forEach(s => console.log(s.transactionType, '|', s.invoiceNumber, '|', s.customerName, '| MGR:', s.managerName));

const remaining = await db.collection('creditledgers').countDocuments({
  $or: [{ managerName: { $exists: false } }, { managerName: '' }, { managerName: null }],
  collectionId: { $exists: true }
});
console.log('\nRemaining without managerName (with collectionId):', remaining);

await mongoose.disconnect();

const ledgers   = db.collection('creditledgers');
const collections = db.collection('cashcollections');
const loads     = db.collection('driverloads');

// Cache to avoid re-querying same collectionId / driverLoadId
const collectionCache = new Map(); // collectionId → { driverLoadId }
const loadCache       = new Map(); // loadId → route string

// Find all ledger entries where managerName is missing/empty AND collectionId exists
const cursor = ledgers.find({
  collectionId: { $exists: true, $ne: null },
  $or: [
    { managerName: { $exists: false } },
    { managerName: '' },
    { managerName: null }
  ]
});

let updated = 0, skipped = 0, errors = 0;
const total = await ledgers.countDocuments({
  collectionId: { $exists: true, $ne: null },
  $or: [{ managerName: { $exists: false } }, { managerName: '' }, { managerName: null }]
});

console.log(`Total ledger entries to process: ${total}`);

while (await cursor.hasNext()) {
  const entry = await cursor.next();
  try {
    const collIdStr = entry.collectionId.toString();

    // Step 1: Get CashCollection (cached)
    if (!collectionCache.has(collIdStr)) {
      const coll = await collections.findOne(
        { _id: entry.collectionId },
        { projection: { driverLoadId: 1 } }
      );
      collectionCache.set(collIdStr, coll?.driverLoadId || null);
    }
    const driverLoadId = collectionCache.get(collIdStr);

    if (!driverLoadId) { skipped++; continue; }

    // Step 2: Get DriverLoad route (cached)
    const loadIdStr = driverLoadId.toString();
    if (!loadCache.has(loadIdStr)) {
      const load = await loads.findOne(
        { _id: driverLoadId },
        { projection: { route: 1 } }
      );
      loadCache.set(loadIdStr, load?.route || null);
    }
    const route = loadCache.get(loadIdStr);

    if (!route) { skipped++; continue; }

    // Step 3: Update managerName
    await ledgers.updateOne(
      { _id: entry._id },
      { $set: { managerName: route } }
    );
    updated++;

    if (updated % 50 === 0) {
      process.stdout.write(`\r  Updated: ${updated} | Skipped: ${skipped} | Errors: ${errors}  `);
    }
  } catch (err) {
    errors++;
    console.error(`\n  Error on entry ${entry._id}:`, err.message);
  }
}

console.log(`\n\nDone!`);
console.log(`  Updated : ${updated}`);
console.log(`  Skipped : ${skipped} (no collectionId → driverLoad chain)`);
console.log(`  Errors  : ${errors}`);

await mongoose.disconnect();
