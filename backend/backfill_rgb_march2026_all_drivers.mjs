import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CashCollection from './src/models/CashCollection.js';

dotenv.config();

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);

  const monthStart = new Date('2026-03-01T00:00:00.000Z');
  const monthEnd = new Date('2026-03-31T23:59:59.999Z');

  const marchRows = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: monthStart, $lte: monthEnd }
  })
    .select('driverId collectionDate rgbCalculation.dayWiseShort rgbCalculation.cumulativeShort')
    .sort({ driverId: 1, collectionDate: 1, _id: 1 });

  const byDriver = new Map();
  for (const row of marchRows) {
    const did = row.driverId?.toString();
    if (!did) continue;
    if (!byDriver.has(did)) byDriver.set(did, []);
    byDriver.get(did).push(row);
  }

  let totalUpdatedRows = 0;
  let touchedDrivers = 0;

  for (const [driverId, rows] of byDriver.entries()) {
    const prev = await CashCollection.findOne({
      driverId,
      segregationStatus: 'Fully Segregated',
      collectionDate: { $lt: monthStart }
    })
      .select('rgbCalculation.cumulativeShort collectionDate')
      .sort({ collectionDate: -1, _id: -1 })
      .lean();

    let running = toNum(prev?.rgbCalculation?.cumulativeShort);
    let updatedForDriver = 0;

    for (const row of rows) {
      const day = toNum(row?.rgbCalculation?.dayWiseShort);
      running += day;

      const stored = toNum(row?.rgbCalculation?.cumulativeShort);
      if (stored !== running) {
        row.rgbCalculation = {
          ...(row.rgbCalculation || {}),
          cumulativeShort: running
        };
        await row.save();
        updatedForDriver++;
        totalUpdatedRows++;
      }
    }

    if (updatedForDriver > 0) {
      touchedDrivers++;
      console.log(`Driver ${driverId}: updated ${updatedForDriver} rows`);
    }
  }

  console.log('\n=== BACKFILL COMPLETE ===');
  console.log(`Drivers with March data: ${byDriver.size}`);
  console.log(`Drivers updated: ${touchedDrivers}`);
  console.log(`Total rows updated: ${totalUpdatedRows}`);

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Backfill error:', err.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
