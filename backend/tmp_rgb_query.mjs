import { MongoClient, ObjectId } from 'mongodb';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '.env') });

// ===== RGB ISSUE DIAGNOSTIC =====
async function diagnoseRgb() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');

  // Find DriverLoads for April 4, 2026
  const april4 = new Date('2026-04-04T00:00:00.000Z');
  const april6 = new Date('2026-04-06T00:00:00.000Z');
  const loads = await db.collection('driverloads').find({
    scheduledDate: { $gte: april4, $lt: april6 }
  }).toArray();

  console.log(`\nFound ${loads.length} driver loads for 04-04 to 05-04`);
  for (const l of loads) {
    const rgbByCategory = (l.pickListItems || []).filter(i => 
      (i.category1 || '').toUpperCase().includes('RGB') ||
      (i.category2 || '').toUpperCase().includes('RGB')
    );
    const rgbByFlag = (l.pickListItems || []).filter(i => i.isRgb);
    console.log(`\n--- ${l.pickListNumber || l.loadNumber || l._id} (${l.driverName})`);
    console.log(`  pickListItems: ${(l.pickListItems||[]).length} total`);
    console.log(`  RGB by category filter: ${rgbByCategory.length}`);
    console.log(`  RGB by isRgb flag: ${rgbByFlag.length}`);
    console.log(`  pickListTotals.rgbTotalSellQty: ${l.pickListTotals?.rgbTotalSellQty}`);
    console.log(`  pickListTotals.rgbTotalLoQty: ${l.pickListTotals?.rgbTotalLoQty}`);
    if ((l.pickListItems||[]).length > 0) {
      const cats = [...new Set((l.pickListItems||[]).map(i => i.category1 || '(empty)'))];
      console.log(`  Category1 values: ${cats.slice(0,10).join(', ')}`);
    }
    if (rgbByCategory.length > 0) {
      console.log(`  Sample RGB item: ${JSON.stringify(rgbByCategory[0])}`);
    }
  }

  // Check PickListExtracted for PL-24692
  const pl = await db.collection('picklistextracteds').findOne({ 
    $or: [
      { loadoutNumber: 'PL-24692' },
      { pickListNumber: 'PL-24692' }
    ]
  });
  if (pl) {
    console.log(`\n=== PickListExtracted for PL-24692 ===`);
    console.log(`  _id: ${pl._id}`);
    console.log(`  rgbTotalSellQty (top-level): ${pl.rgbTotalSellQty}`);
    console.log(`  rgbTotalLoQty (top-level): ${pl.rgbTotalLoQty}`);
    console.log(`  rgbBottleTracking: ${JSON.stringify(pl.rgbBottleTracking)}`);
    const rgbItems = (pl.items || []).filter(i => 
      (i.category1 || '').toUpperCase().includes('RGB') ||
      (i.category2 || '').toUpperCase().includes('RGB')
    );
    console.log(`  Items.length: ${(pl.items||[]).length}`);
    console.log(`  RGB items: ${rgbItems.length}`);
    const cats = [...new Set((pl.items||[]).map(i => i.category1 || '(empty)'))];
    console.log(`  Category1 values in items: ${cats.join(', ')}`);
    if (rgbItems.length > 0) {
      console.log(`  Sample RGB item: ${JSON.stringify(rgbItems[0])}`);
    }
  } else {
    console.log(`\nNo PickListExtracted found for PL-24692`);
  }

  await client.close();
  process.exit(0);
}

diagnoseRgb2().catch(e => { console.error(e); process.exit(1); });

async function diagnoseRgb2() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');

  // Find all driver loads with rgbTotalSellQty=0 that have a pickListId
  // These are candidates for the broken state
  const brokenLoads = await db.collection('driverloads').find({
    pickListId: { $exists: true, $ne: null },
    $or: [
      { 'pickListTotals.rgbTotalSellQty': 0 },
      { 'pickListTotals.rgbTotalSellQty': { $exists: false } }
    ]
  }).project({
    driverName: 1, pickListNumber: 1, scheduledDate: 1,
    'pickListTotals.rgbTotalSellQty': 1, 'pickListTotals.rgbTotalLoQty': 1,
    pickListItems: { $slice: 1 }
  }).sort({ scheduledDate: -1 }).limit(10).toArray();

  console.log(`\nLoads with rgbTotalSellQty=0 (most recent 10):`);
  brokenLoads.forEach(l => {
    const hasItems = l.pickListItems?.length > 0;
    console.log(`  ${l.driverName} | ${l.pickListNumber} | ${l.scheduledDate?.toISOString()?.split('T')[0]} | ` +
      `rgbSellQty=${l.pickListTotals?.rgbTotalSellQty} | hasItems=${hasItems}`);
  });

  // Look for Sonu driver
  const sonuLoads = await db.collection('driverloads').find({
    driverName: { $regex: /sonu/i }
  }).project({
    driverName: 1, pickListNumber: 1, scheduledDate: 1,
    'pickListTotals.rgbTotalSellQty': 1, 'pickListTotals.rgbTotalLoQty': 1
  }).sort({ scheduledDate: -1 }).limit(5).toArray();
  console.log(`\nSonu driver loads:`);
  sonuLoads.forEach(l => console.log(`  ${l.driverName} | ${l.pickListNumber} | ${l.scheduledDate?.toISOString()?.split('T')[0]} | rgb=${l.pickListTotals?.rgbTotalSellQty}`));

  // Look for Sonu in cashcollections  
  const sonuCols = await db.collection('cashcollections').aggregate([
    { $lookup: { from: 'drivers', localField: 'driverId', foreignField: '_id', as: 'driver' } },
    { $match: { 'driver.name': { $regex: /sonu/i } } },
    { $project: { driverName: { $arrayElemAt: ['$driver.name', 0] }, collectionDate: 1, segregationStatus: 1, driverLoadId: 1, 'rgbCalculation.sellQty': 1 } },
    { $sort: { collectionDate: -1 } }, { $limit: 5 }
  ]).toArray();
  console.log(`\nSonu cash collections:`);
  sonuCols.forEach(c => console.log(`  ${c.driverName} | ${c.collectionDate?.toISOString()?.split('T')[0]} | ${c.segregationStatus} | rgbSellQty=${c.rgbCalculation?.sellQty}`));

  await client.close();
  process.exit(0);
}


diagnoseRgb2().catch(e => { console.error(e); process.exit(1); });

// ===== ORIGINAL SCRIPT BELOW (DISABLED) =====
// eslint-disable-next-line no-constant-condition
if (false) {

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');
  const col = db.collection('rgbtrackings');

  // First: see a sample doc to understand the date fields
  const sample = await col.findOne({});
  console.log('\n=== Sample document keys & date fields ===');
  if (sample) {
    Object.entries(sample).forEach(([k, v]) => {
      if (v instanceof Date || (typeof v === 'string' && v.match(/^\d{4}-\d{2}-\d{2}/))) {
        console.log(`  ${k}: ${v}`);
      } else {
        console.log(`  ${k}: [${typeof v}]`);
      }
    });
  }

  const total = await col.countDocuments({});
  console.log(`\nTotal docs in collection: ${total}`);

  // Check oldest and newest docs by any date field
  const oldest = await col.find({}).sort({ _id: 1 }).limit(3).toArray();
  console.log('\n=== 3 oldest by _id (insertion order) ===');
  oldest.forEach(d => {
    const dt = d._id.getTimestamp();
    console.log(`  Driver: ${d.driverName || d.driver || '?'} | _id date: ${dt.toISOString().split('T')[0]} | date field: ${d.date || d.trackingDate || d.createdAt || '-'}`);
  });

  const cutoff = new Date('2026-02-28T00:00:00.000Z');

  // Try filtering on the ObjectId timestamp (embedded in _id)
  const { ObjectId } = await import('mongodb');
  const cutoffId = ObjectId.createFromTime(cutoff.getTime() / 1000);
  const countByCutoff = await col.countDocuments({ _id: { $lt: cutoffId } });
  console.log(`\nDocs with _id timestamp < 28 Feb 2026: ${countByCutoff}`);

  const drivers = await col.aggregate([
    { $match: { _id: { $lt: cutoffId } } },
    { $group: {
        _id: '$driverId',
        driverName: { $first: '$driverName' },
        count: { $sum: 1 },
        oldest: { $min: '$_id' },
        newest: { $max: '$_id' }
    }},
    { $sort: { driverName: 1 } }
  ]).toArray();

  if (drivers.length === 0) {
    console.log('No drivers found with records before 28 Feb 2026.');
  } else {
    console.log('\nDriver-wise breakdown (by _id timestamp):');
    console.log('─'.repeat(90));
    drivers.forEach(d => {
      const name = (d.driverName || '(no name)').padEnd(25);
      const from = d.oldest ? d.oldest.getTimestamp().toISOString().split('T')[0] : '-';
      const to   = d.newest ? d.newest.getTimestamp().toISOString().split('T')[0] : '-';
      console.log(`  ${name} | Records: ${String(d.count).padStart(4)} | ${from} → ${to}`);
    });
    console.log('─'.repeat(90));
  }

  await client.close();
}

main().catch(err => { console.error(err); process.exit(1); });
} // end if(false)
