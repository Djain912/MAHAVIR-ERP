import dotenv from 'dotenv';
import mongoose from 'mongoose';
import dns from 'node:dns';

import Expense from '../models/Expense.js';
import Driver from '../models/Driver.js';

dotenv.config();

const NOTE_VALUES = {
  note2000: 2000,
  note500: 500,
  note200: 200,
  note100: 100,
  note50: 50,
  note20: 20,
  note10: 10
};

const parseArgs = () => {
  const args = process.argv.slice(2);
  const out = {
    date: '2026-05-02'
  };

  for (const arg of args) {
    if (arg.startsWith('--date=')) {
      out.date = arg.split('=')[1] || out.date;
    }
  }

  return out;
};

const configureDnsForSrv = (uri) => {
  if (!uri?.startsWith('mongodb+srv://')) return;

  const configuredServers = (process.env.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configuredServers.length === 0) return;

  try {
    dns.setServers(configuredServers);
    console.log(`Using DNS servers for MongoDB SRV: ${configuredServers.join(', ')}`);
  } catch (err) {
    console.warn(`Could not set custom DNS servers: ${err.message}`);
  }
};

const getBounds = (dateStr) => {
  const start = new Date(`${dateStr}T00:00:00.000`);
  const end = new Date(`${dateStr}T23:59:59.999`);
  return { start, end };
};

const calcDenominationAmount = (denoms = {}) => {
  let notesTotal = 0;

  for (const [key, value] of Object.entries(NOTE_VALUES)) {
    notesTotal += (Number(denoms?.[key]) || 0) * value;
  }

  let coinsAmount = 0;
  if (denoms?.coins !== undefined && Number(denoms.coins) > 0) {
    coinsAmount = Number(denoms.coins) || 0;
  } else {
    coinsAmount += (Number(denoms?.coin10) || 0) * 10;
    coinsAmount += (Number(denoms?.coin5) || 0) * 5;
    coinsAmount += (Number(denoms?.coin2) || 0) * 2;
    coinsAmount += (Number(denoms?.coin1) || 0) * 1;
  }

  return {
    notesTotal,
    coinsAmount,
    total: notesTotal + coinsAmount
  };
};

const run = async () => {
  const { date } = parseArgs();

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing');
  }

  const { start, end } = getBounds(date);

  configureDnsForSrv(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI);

  try {
    const driverIds = await Driver.distinct('_id', { role: 'Driver' });

    const cashExpenses = await Expense.find({
      paymentMode: 'Cash',
      status: { $ne: 'Rejected' },
      date: { $gte: start, $lte: end },
      $and: [
        { createdBy: { $nin: driverIds } },
        { remarks: { $not: /auto-created from cash collection bifurcation/i } },
        { description: { $not: /from driver collection/i } }
      ]
    })
      .select('date category subCategory description amount denominations remarks createdBy createdAt updatedAt')
      .lean();

    const rows = cashExpenses.map((expense) => {
      const calc = calcDenominationAmount(expense.denominations || {});
      const amount = Number(expense.amount) || 0;
      const diff = Number((calc.total - amount).toFixed(2));

      return {
        id: String(expense._id),
        date: expense.date,
        category: expense.category,
        description: expense.description || expense.subCategory || '',
        amount,
        denominationAmount: calc.total,
        notesAmount: calc.notesTotal,
        coinsAmount: calc.coinsAmount,
        diff,
        denominations: expense.denominations || {}
      };
    });

    const mismatches = rows.filter((r) => Math.abs(r.diff) > 0.5);

    const summary = {
      date,
      totalRows: rows.length,
      mismatchedRows: mismatches.length,
      totalCashExpenseAmount: Number(rows.reduce((s, r) => s + r.amount, 0).toFixed(2)),
      totalDenominationAmount: Number(rows.reduce((s, r) => s + r.denominationAmount, 0).toFixed(2)),
      totalMismatchAmount: Number(mismatches.reduce((s, r) => s + r.diff, 0).toFixed(2))
    };

    console.log('\n=== EXPENSE DENOMINATION DRIFT AUDIT ===');
    console.log(JSON.stringify(summary, null, 2));

    if (mismatches.length === 0) {
      console.log('\nNo mismatched cash expense denomination rows found for this date.');
      return;
    }

    console.log('\n=== MISMATCHED ROWS ===');
    console.log(JSON.stringify(mismatches, null, 2));
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('Audit failed:', err.message);
  process.exit(1);
});
