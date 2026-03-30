import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CashCollection from './src/models/CashCollection.js';
import Driver from './src/models/Driver.js';
import { getDriverWiseRGBStats, getDriverMonthlyStats } from './src/services/cashCollectionService.js';

dotenv.config();

const toNum = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function getCashShortMore(col) {
  const plExp = toNum(col.picklistCollection?.expectedAmount);
  const plCash = toNum(col.picklistCollection?.cashCollection?.totalCash);
  const plCheque = toNum(col.picklistCollection?.chequeAmount);
  const plCredit = toNum(col.picklistCollection?.creditAmount);
  const plBC = toNum(col.picklistCollection?.totalBillCancelAmount ?? col.picklistCollection?.billCancelAmount);
  const plExpense = toNum(col.commonCollection?.dailyExpenseAmount ?? col.dailyExpenseAmount);
  return plExp - (plBC + plCash + plCheque + plCredit + plExpense);
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);

  const monthStart = new Date('2026-03-01T00:00:00.000Z');
  const monthEnd = new Date('2026-03-31T23:59:59.999Z');

  const allMarch = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: monthStart, $lte: monthEnd }
  })
    .select('driverId collectionDate picklistCollection commonCollection dailyExpenseAmount')
    .sort({ collectionDate: 1, _id: 1 })
    .lean();

  const byDriver = new Map();
  for (const c of allMarch) {
    const did = c.driverId?.toString();
    if (!did) continue;
    if (!byDriver.has(did)) byDriver.set(did, []);
    byDriver.get(did).push(c);
  }

  const driverIds = Array.from(byDriver.keys());
  const drivers = await Driver.find({ _id: { $in: driverIds } }).select('name phone').lean();
  const driverMap = new Map(drivers.map((d) => [d._id.toString(), d]));

  const monthData = await getDriverMonthlyStats(2026, 3);
  const monthMap = new Map((monthData.drivers || []).map((d) => [String(d.driverId), d]));

  const driverWiseData = await getDriverWiseRGBStats(new Date('2026-03-01'), new Date('2026-03-31'));
  const driverWiseMap = new Map((driverWiseData.drivers || []).map((d) => [String(d.driverId), d]));

  const monthlyMismatch = [];
  const driverWiseMismatch = [];

  for (const [driverId, rows] of byDriver.entries()) {
    const meta = driverMap.get(driverId) || { name: 'Unknown', phone: '' };

    const prev = await CashCollection.findOne({
      driverId,
      segregationStatus: 'Fully Segregated',
      collectionDate: { $lt: monthStart }
    })
      .select('picklistCollection commonCollection dailyExpenseAmount collectionDate')
      .sort({ collectionDate: -1, _id: -1 })
      .lean();

    const openingCash = prev ? getCashShortMore(prev) : 0;
    const monthSum = rows.reduce((s, r) => s + getCashShortMore(r), 0);
    const expectedClosing = openingCash + monthSum;

    const monthly = monthMap.get(driverId);
    const monthlyClosing = toNum(monthly?.closingCashCumulative);
    const monthlyTotal = toNum(monthly?.monthlyCashTotal);

    if (Math.abs(monthlyTotal - monthSum) > 0.01 || Math.abs(monthlyClosing - expectedClosing) > 0.01) {
      monthlyMismatch.push({
        driverName: meta.name,
        phone: meta.phone,
        openingCash,
        monthSum,
        expectedClosing,
        monthlyTotal,
        monthlyClosing
      });
    }

    const dw = driverWiseMap.get(driverId);
    const dwCashCumul = toNum(dw?.cumulativeCashShortMore);
    if (Math.abs(dwCashCumul - expectedClosing) > 0.01) {
      driverWiseMismatch.push({
        driverName: meta.name,
        phone: meta.phone,
        expectedClosing,
        driverWiseCashCumul: dwCashCumul
      });
    }
  }

  console.log('=== CASH MARCH 2026 AUDIT (ALL DRIVERS) ===');
  console.log(`Drivers with March data: ${byDriver.size}`);
  console.log(`Monthly endpoint mismatches: ${monthlyMismatch.length}`);
  console.log(`Driver-wise Cash Cumul mismatches: ${driverWiseMismatch.length}`);

  if (monthlyMismatch.length > 0) {
    console.log('\n--- Monthly Mismatch Drivers ---');
    for (const m of monthlyMismatch) {
      console.log(`${m.driverName} (${m.phone}) | expectedTotal=${m.monthSum.toFixed(2)} apiTotal=${m.monthlyTotal.toFixed(2)} | expectedClosing=${m.expectedClosing.toFixed(2)} apiClosing=${m.monthlyClosing.toFixed(2)}`);
    }
  }

  if (driverWiseMismatch.length > 0) {
    console.log('\n--- Driver-wise Cash Cumul Mismatch Drivers ---');
    for (const d of driverWiseMismatch) {
      console.log(`${d.driverName} (${d.phone}) | expectedClosing=${d.expectedClosing.toFixed(2)} driverWiseCumul=${d.driverWiseCashCumul.toFixed(2)}`);
    }
  }

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Audit error:', err.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
