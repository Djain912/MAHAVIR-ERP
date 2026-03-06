import { MongoClient } from 'mongodb';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '.env') });

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');

  const cashCol = db.collection('cashcollections');
  const rgbCol  = db.collection('rgbtrackings');

  // ─── cutoff: up to AND INCLUDING 4th March 2026 (end of day IST = UTC+5:30) ───
  const cutoff = new Date('2026-03-04T18:29:59.999Z'); // 4 Mar 2026 23:59:59 IST

  // ═══════════════════════════════════════════════════════════════
  //  STEP 0 — PREVIEW (how many docs will be affected)
  // ═══════════════════════════════════════════════════════════════
  const affectedCount = await cashCol.countDocuments({
    collectionDate: { $lte: cutoff },
    rgbCalculation: { $exists: true }
  });
  const rgbTrackingCount = await rgbCol.countDocuments({});

  console.log('\n══════════════════════════════════════════════════');
  console.log('  PREVIEW — NO CHANGES MADE YET');
  console.log('══════════════════════════════════════════════════');
  console.log(`  CashCollections with rgbCalculation up to 4 Mar : ${affectedCount}`);
  console.log(`  RGBTracking records (all)                        : ${rgbTrackingCount}`);
  console.log('══════════════════════════════════════════════════\n');

  if (affectedCount === 0 && rgbTrackingCount === 0) {
    console.log('Nothing to do. Exiting.');
    await client.close();
    return;
  }

  // ═══════════════════════════════════════════════════════════════
  //  STEP 1 — BACKUP
  // ═══════════════════════════════════════════════════════════════
  console.log('📦 Taking backup ...');

  // Backup: only the _id + rgbCalculation field of affected cash collections
  const cashBackup = await cashCol.find(
    { collectionDate: { $lte: cutoff }, rgbCalculation: { $exists: true } },
    { projection: { _id: 1, collectionDate: 1, driverId: 1, rgbCalculation: 1 } }
  ).toArray();

  // Backup: full rgbtrackings collection
  const rgbBackup = await rgbCol.find({}).toArray();

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const cashBackupFile = resolve(__dirname, `backup_cashcollections_rgbCalc_${timestamp}.json`);
  const rgbBackupFile  = resolve(__dirname, `backup_rgbtrackings_${timestamp}.json`);

  writeFileSync(cashBackupFile, JSON.stringify(cashBackup, null, 2));
  writeFileSync(rgbBackupFile,  JSON.stringify(rgbBackup,  null, 2));

  console.log(`  ✅ CashCollections backup → ${cashBackupFile}  (${cashBackup.length} docs)`);
  console.log(`  ✅ RGBTrackings backup    → ${rgbBackupFile}   (${rgbBackup.length} docs)\n`);

  // ═══════════════════════════════════════════════════════════════
  //  STEP 2 — Unset rgbCalculation from CashCollections up to 4 Mar
  // ═══════════════════════════════════════════════════════════════
  console.log('🔧 Step 1: Unsetting rgbCalculation from CashCollections up to 4 Mar 2026 ...');
  const unsetResult = await cashCol.updateMany(
    { collectionDate: { $lte: cutoff }, rgbCalculation: { $exists: true } },
    { $unset: { rgbCalculation: '' } }
  );
  console.log(`  ✅ Modified: ${unsetResult.modifiedCount} CashCollection documents\n`);

  // ═══════════════════════════════════════════════════════════════
  //  STEP 3 — Delete ALL RGBTracking records
  // ═══════════════════════════════════════════════════════════════
  console.log('🗑️  Step 2: Deleting ALL RGBTracking records ...');
  const deleteResult = await rgbCol.deleteMany({});
  console.log(`  ✅ Deleted: ${deleteResult.deletedCount} RGBTracking documents\n`);

  // ═══════════════════════════════════════════════════════════════
  //  DONE
  // ═══════════════════════════════════════════════════════════════
  console.log('══════════════════════════════════════════════════');
  console.log('  ✅ ALL DONE — RGB Reconciliation page will now show 0');
  console.log('  ℹ️  To RESTORE, use the backup files above.');
  console.log('══════════════════════════════════════════════════\n');

  await client.close();
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
