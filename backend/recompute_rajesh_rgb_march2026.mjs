import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';

dotenv.config();

async function recomputeRajeshMarch2026() {
  await mongoose.connect(process.env.MONGODB_URI);

  const driver = await Driver.findOne({ phone: '9082547057' }).lean();
  if (!driver?._id) {
    throw new Error('Rajesh (9082547057) not found');
  }

  const monthStart = new Date('2026-03-01T00:00:00.000Z');
  const monthEnd = new Date('2026-03-31T23:59:59.999Z');

  const previous = await CashCollection.findOne({
    driverId: driver._id,
    segregationStatus: 'Fully Segregated',
    collectionDate: { $lt: monthStart }
  })
    .select('collectionDate rgbCalculation.cumulativeShort')
    .sort({ collectionDate: -1, _id: -1 })
    .lean();

  let running = Number(previous?.rgbCalculation?.cumulativeShort || 0);
  console.log(`Driver: ${driver.name} (${driver.phone})`);
  console.log(`Opening cumulative before March: ${running}`);

  const rows = await CashCollection.find({
    driverId: driver._id,
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: monthStart, $lte: monthEnd }
  })
    .select('collectionDate rgbCalculation.dayWiseShort rgbCalculation.cumulativeShort')
    .sort({ collectionDate: 1, _id: 1 });

  if (rows.length === 0) {
    console.log('No settled collections found for Rajesh in March 2026');
    await mongoose.disconnect();
    return;
  }

  let updates = 0;
  for (const row of rows) {
    const day = Number(row.rgbCalculation?.dayWiseShort || 0);
    running += day;

    const oldCumulative = Number(row.rgbCalculation?.cumulativeShort || 0);
    if (oldCumulative !== running) {
      row.rgbCalculation = {
        ...(row.rgbCalculation || {}),
        cumulativeShort: running
      };
      await row.save();
      updates++;

      const d = new Date(row.collectionDate).toLocaleDateString('en-IN');
      console.log(`${d} | day=${day} | old=${oldCumulative} -> new=${running}`);
    }
  }

  console.log(`Updated rows: ${updates}`);
  console.log(`Final cumulative after March recompute: ${running}`);

  await mongoose.disconnect();
}

recomputeRajeshMarch2026().catch(async (err) => {
  console.error('Error:', err.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
