import { MongoClient, ObjectId } from 'mongodb';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '.env') });

// ── Point to your backup files ──
const CASH_BACKUP_FILE = resolve(__dirname, 'backup_cashcollections_rgbCalc_2026-03-05T20-32-52-778Z.json');
const RGB_BACKUP_FILE  = resolve(__dirname, 'backup_rgbtrackings_2026-03-05T20-32-52-778Z.json');

function reviveDates(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(reviveDates);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '$oid') return new ObjectId(v);
    if (k === '$date') return new Date(v);
    if (typeof v === 'object' && v !== null) {
      if ('$oid'  in v) { out[k] = new ObjectId(v['$oid']);  continue; }
      if ('$date' in v) { out[k] = new Date(v['$date']);     continue; }
      out[k] = reviveDates(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');

  const cashCol = db.collection('cashcollections');
  const rgbCol  = db.collection('rgbtrackings');

  // ── Read backups ──
  const cashBackup = JSON.parse(readFileSync(CASH_BACKUP_FILE, 'utf8'));
  const rgbBackup  = JSON.parse(readFileSync(RGB_BACKUP_FILE,  'utf8'));

  console.log(`\n📦 Backup loaded:`);
  console.log(`   CashCollections to restore : ${cashBackup.length}`);
  console.log(`   RGBTracking docs to insert : ${rgbBackup.length}\n`);

  // ══════════════════════════════════════════════════════
  //  STEP 1 — Restore rgbCalculation into CashCollections
  // ══════════════════════════════════════════════════════
  console.log('🔧 Step 1: Restoring rgbCalculation into CashCollections ...');
  let cashRestored = 0;
  for (const doc of cashBackup) {
    const id = typeof doc._id === 'object' && doc._id['$oid']
      ? new ObjectId(doc._id['$oid'])
      : new ObjectId(doc._id);
    const rgbCalc = reviveDates(doc.rgbCalculation);
    const result = await cashCol.updateOne(
      { _id: id },
      { $set: { rgbCalculation: rgbCalc } }
    );
    if (result.modifiedCount > 0) cashRestored++;
  }
  console.log(`   ✅ Restored rgbCalculation in ${cashRestored} / ${cashBackup.length} CashCollections\n`);

  // ══════════════════════════════════════════════════════
  //  STEP 2 — Re-insert RGBTracking records
  // ══════════════════════════════════════════════════════
  console.log('📥 Step 2: Re-inserting RGBTracking records ...');
  
  // Clear any that may have been created after the reset
  const existing = await rgbCol.countDocuments({});
  if (existing > 0) {
    await rgbCol.deleteMany({});
    console.log(`   ⚠️  Cleared ${existing} existing RGBTracking docs first`);
  }

  // Convert ObjectId/$date strings back to proper BSON types
  const docsToInsert = rgbBackup.map(doc => {
    const converted = reviveDates(doc);
    // Ensure _id is ObjectId
    if (doc._id && doc._id['$oid']) converted._id = new ObjectId(doc._id['$oid']);
    return converted;
  });

  const insertResult = await rgbCol.insertMany(docsToInsert);
  console.log(`   ✅ Inserted ${insertResult.insertedCount} RGBTracking documents\n`);

  // ══════════════════════════════════════════════════════
  //  DONE
  // ══════════════════════════════════════════════════════
  console.log('══════════════════════════════════════════════════');
  console.log('  ✅ RESTORE COMPLETE — RGB Reconciliation page is back to its previous state');
  console.log('══════════════════════════════════════════════════\n');

  await client.close();
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
