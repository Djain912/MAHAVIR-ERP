import { MongoClient } from 'mongodb';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '.env') });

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
