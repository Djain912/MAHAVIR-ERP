import { MongoClient } from 'mongodb';
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, 'backend/.env') });

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('cocacola_erp');
  const col = db.collection('rgbtrackings');

  const cutoff = new Date('2026-02-28T00:00:00.000Z');

  const total = await col.countDocuments({ createdAt: { $lt: cutoff } });
  console.log(`\n=== Total records before 28 Feb 2026: ${total} ===\n`);

  const drivers = await col.aggregate([
    { $match: { createdAt: { $lt: cutoff } } },
    { $group: {
        _id: '$driverId',
        driverName: { $first: '$driverName' },
        count: { $sum: 1 },
        oldest: { $min: '$createdAt' },
        newest: { $max: '$createdAt' }
    }},
    { $sort: { driverName: 1 } }
  ]).toArray();

  if (drivers.length === 0) {
    console.log('No drivers found with records before 28 Feb 2026.');
  } else {
    console.log('Driver-wise breakdown:');
    console.log('─'.repeat(80));
    drivers.forEach(d => {
      const name = d.driverName || '(no name)';
      const from = d.oldest ? d.oldest.toISOString().split('T')[0] : '-';
      const to   = d.newest ? d.newest.toISOString().split('T')[0] : '-';
      console.log(`  ${name.padEnd(25)} | Records: ${String(d.count).padStart(4)} | ${from} → ${to}`);
    });
    console.log('─'.repeat(80));
  }

  await client.close();
}

main().catch(err => { console.error(err); process.exit(1); });
