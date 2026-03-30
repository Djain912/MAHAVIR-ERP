import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import { getDriverWiseRGBStats, getDriverMonthlyStats } from './src/services/cashCollectionService.js';

dotenv.config();

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);

  const monthStart = new Date('2026-03-01T00:00:00.000Z');
  const monthEnd = new Date('2026-03-31T23:59:59.999Z');

  const collections = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: monthStart, $lte: monthEnd }
  })
    .select('driverId collectionDate rgbCalculation.dayWiseShort rgbCalculation.cumulativeShort')
    .sort({ collectionDate: 1, _id: 1 })
    .lean();

  const byDriver = new Map();
  for (const c of collections) {
    const did = c.driverId?.toString();
    if (!did) continue;
    if (!byDriver.has(did)) byDriver.set(did, []);
    byDriver.get(did).push(c);
  }

  const driverIds = Array.from(byDriver.keys());
  const drivers = await Driver.find({ _id: { $in: driverIds } }).select('name phone').lean();
  const driverMap = new Map(drivers.map((d) => [d._id.toString(), d]));

  const chainIssues = [];
  const finalIssues = [];

  for (const [driverId, rows] of byDriver.entries()) {
    const previous = await CashCollection.findOne({
      driverId,
      segregationStatus: 'Fully Segregated',
      collectionDate: { $lt: monthStart }
    })
      .select('rgbCalculation.cumulativeShort collectionDate')
      .sort({ collectionDate: -1, _id: -1 })
      .lean();

    const opening = toNum(previous?.rgbCalculation?.cumulativeShort);
    let running = opening;
    let monthSum = 0;

    for (const row of rows) {
      const day = toNum(row?.rgbCalculation?.dayWiseShort);
      const stored = toNum(row?.rgbCalculation?.cumulativeShort);
      monthSum += day;
      running += day;
      if (stored !== running) {
        const meta = driverMap.get(driverId) || { name: 'Unknown', phone: '' };
        chainIssues.push({
          driverId,
          driverName: meta.name,
          phone: meta.phone,
          date: new Date(row.collectionDate).toISOString().slice(0, 10),
          dayWiseShort: day,
          expectedCumulative: running,
          storedCumulative: stored
        });
      }
    }

    const expectedFinal = opening + monthSum;
    const last = rows[rows.length - 1];
    const storedFinal = toNum(last?.rgbCalculation?.cumulativeShort);
    if (storedFinal !== expectedFinal) {
      const meta = driverMap.get(driverId) || { name: 'Unknown', phone: '' };
      finalIssues.push({
        driverId,
        driverName: meta.name,
        phone: meta.phone,
        opening,
        monthSum,
        expectedFinal,
        storedFinal
      });
    }
  }

  const dw = await getDriverWiseRGBStats(new Date('2026-03-01'), new Date('2026-03-31'));
  const mv = await getDriverMonthlyStats(2026, 3);
  const dwByDriver = new Map((dw.drivers || []).map((d) => [String(d.driverId), d]));

  const apiMismatch = [];
  for (const m of mv.drivers || []) {
    const d = dwByDriver.get(String(m.driverId));
    if (!d) continue;
    const monthlyClosing = toNum(m.closingRGBCumulative);
    const driverWiseClosing = toNum(d.latestCumulativeShort);
    if (monthlyClosing !== driverWiseClosing) {
      apiMismatch.push({
        driverName: m.driverName,
        phone: m.driverPhone,
        monthlyClosing,
        driverWiseClosing
      });
    }
  }

  console.log('=== RGB MARCH 2026 AUDIT (ALL DRIVERS) ===');
  console.log(`Drivers with March data: ${byDriver.size}`);
  console.log(`Chain mismatch rows: ${chainIssues.length}`);
  console.log(`Final month mismatch drivers: ${finalIssues.length}`);
  console.log(`Monthly vs Driver-wise API mismatches: ${apiMismatch.length}`);

  if (finalIssues.length > 0) {
    console.log('\n--- Final Mismatch Drivers ---');
    for (const f of finalIssues) {
      console.log(`${f.driverName} (${f.phone}) | opening=${f.opening} monthSum=${f.monthSum} expectedFinal=${f.expectedFinal} storedFinal=${f.storedFinal}`);
    }
  }

  if (chainIssues.length > 0) {
    console.log('\n--- Chain Mismatch Samples (first 25) ---');
    for (const c of chainIssues.slice(0, 25)) {
      console.log(`${c.driverName} (${c.phone}) ${c.date} | day=${c.dayWiseShort} expectedCum=${c.expectedCumulative} storedCum=${c.storedCumulative}`);
    }
  }

  if (apiMismatch.length > 0) {
    console.log('\n--- API Mismatch Drivers ---');
    for (const a of apiMismatch) {
      console.log(`${a.driverName} (${a.phone}) | monthly=${a.monthlyClosing} driverWise=${a.driverWiseClosing}`);
    }
  }

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Audit error:', err.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
