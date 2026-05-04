import dotenv from 'dotenv';
import mongoose from 'mongoose';
import dns from 'node:dns';

import { getCashAllocations } from '../services/cashCollectionService.js';
import DenominationAdjustment from '../models/DenominationAdjustment.js';

dotenv.config();

const ALLOWED_NOTES = [2000, 500, 200, 100, 50, 20, 10];

const configureDnsForSrv = (uri) => {
  if (!uri?.startsWith('mongodb+srv://')) return;

  const configuredServers = (process.env.MONGODB_DNS_SERVERS || '8.8.8.8,1.1.1.1')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

  if (configuredServers.length === 0) return;

  try {
    dns.setServers(configuredServers);
    console.log(`Using DNS servers for MongoDB SRV: ${configuredServers.join(', ')}`);
  } catch (error) {
    console.warn(`Could not set custom DNS servers: ${error.message}`);
  }
};

const parseArgs = () => {
  const args = process.argv.slice(2);
  const out = {
    date: '2026-05-02',
    apply: false,
    adjustedByName: 'SYSTEM_REPAIR_SCRIPT',
    remarks: 'Auto-repair: reconcile denomination breakdown with raw allocation items',
    force: false
  };

  for (const arg of args) {
    if (arg === '--apply') out.apply = true;
    if (arg === '--force') out.force = true;
    if (arg.startsWith('--date=')) out.date = arg.split('=')[1] || out.date;
    if (arg.startsWith('--by=')) out.adjustedByName = arg.split('=')[1] || out.adjustedByName;
    if (arg.startsWith('--remarks=')) out.remarks = arg.split('=')[1] || out.remarks;
  }

  return out;
};

const getDayBounds = (dateStr) => {
  const start = new Date(`${dateStr}T00:00:00.000`);
  const end = new Date(`${dateStr}T23:59:59.999`);
  return { start, end };
};

const toMap = (denominations = []) => {
  const map = new Map();
  for (const row of denominations) {
    const noteValue = Number(row.noteValue || row.note);
    const noteCount = Number(row.noteCount || row.count || 0);
    if (!Number.isFinite(noteValue) || noteValue <= 0) continue;
    if (!Number.isFinite(noteCount) || noteCount === 0) continue;

    const prev = map.get(noteValue) || 0;
    map.set(noteValue, prev + noteCount);
  }
  return map;
};

const mapFromAllocationItems = (items = []) => {
  const noteMap = new Map();
  let coins = 0;

  for (const item of items) {
    const itemMap = toMap(item.denominations || []);
    for (const [noteValue, noteCount] of itemMap.entries()) {
      noteMap.set(noteValue, (noteMap.get(noteValue) || 0) + noteCount);
    }
    coins += Number(item.coins) || 0;
  }

  return { noteMap, coins };
};

const mapFromBreakdown = (breakdown = []) => {
  const noteMap = new Map();
  for (const row of breakdown) {
    const noteValue = Number(row.noteValue);
    const noteCount = Number(row.noteCount) || 0;
    if (!Number.isFinite(noteValue) || noteValue <= 0) continue;
    if (noteCount === 0) continue;
    noteMap.set(noteValue, noteCount);
  }
  return noteMap;
};

const toSortedArray = (noteMap) => {
  return [...noteMap.entries()]
    .filter(([noteValue, noteCount]) => Number(noteValue) > 0 && Number(noteCount) !== 0)
    .sort((a, b) => b[0] - a[0])
    .map(([noteValue, noteCount]) => ({ noteValue, noteCount }));
};

const totalFrom = (denominations, coins = 0) => {
  const notesTotal = denominations.reduce((sum, d) => sum + (Number(d.noteValue) * Number(d.noteCount)), 0);
  return notesTotal + (Number(coins) || 0);
};

const diffSnapshot = (beforeMap, afterMap, beforeCoins, afterCoins) => {
  const allNotes = new Set([...beforeMap.keys(), ...afterMap.keys()]);
  const noteDiffs = [...allNotes]
    .sort((a, b) => b - a)
    .map((noteValue) => ({
      noteValue,
      before: beforeMap.get(noteValue) || 0,
      after: afterMap.get(noteValue) || 0,
      diff: (afterMap.get(noteValue) || 0) - (beforeMap.get(noteValue) || 0)
    }))
    .filter((row) => row.diff !== 0);

  return {
    noteDiffs,
    coinsDiff: (Number(afterCoins) || 0) - (Number(beforeCoins) || 0)
  };
};

const hasOnlyEditableDenoms = (noteMap) => {
  for (const noteValue of noteMap.keys()) {
    if (!ALLOWED_NOTES.includes(Number(noteValue))) {
      return false;
    }
  }
  return true;
};

const run = async () => {
  const { date, apply, adjustedByName, remarks, force } = parseArgs();
  const { start, end } = getDayBounds(date);

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing in environment');
  }

  configureDnsForSrv(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI);

  try {
    const allocations = await getCashAllocations({ startDate: date, endDate: date });

    const effectiveMap = mapFromBreakdown(allocations?.summary?.denominationBreakdown || []);
    const effectiveCoins = Number(allocations?.summary?.totalCoins) || 0;

    const { noteMap: rawMap, coins: rawCoins } = mapFromAllocationItems(allocations?.items || []);

    if (!hasOnlyEditableDenoms(effectiveMap) || !hasOnlyEditableDenoms(rawMap)) {
      throw new Error('Found non-editable note values in data. Aborting for safety.');
    }

    const beforeDenominations = toSortedArray(effectiveMap);
    const afterDenominations = toSortedArray(rawMap);

    const beforeTotal = totalFrom(beforeDenominations, effectiveCoins);
    const afterTotal = totalFrom(afterDenominations, rawCoins);

    const delta = diffSnapshot(effectiveMap, rawMap, effectiveCoins, rawCoins);

    const output = {
      date,
      apply,
      safety: {
        force,
        noteValuesChecked: ALLOWED_NOTES
      },
      totals: {
        totalCashAllocated: Number(allocations?.summary?.totalCashAllocated) || 0,
        currentEffectiveTotal: beforeTotal,
        targetRawItemsTotal: afterTotal,
        currentEffectiveCoins: effectiveCoins,
        targetRawItemsCoins: rawCoins
      },
      counts: {
        totalItems: Number(allocations?.summary?.totalItems) || 0,
        adjustmentsToApplyByScript: delta.noteDiffs.length + (delta.coinsDiff !== 0 ? 1 : 0)
      },
      noteDiffs: delta.noteDiffs,
      coinsDiff: delta.coinsDiff
    };

    console.log('\n=== REPAIR PREVIEW ===');
    console.log(JSON.stringify(output, null, 2));

    const alreadyAligned = delta.noteDiffs.length === 0 && delta.coinsDiff === 0;
    if (alreadyAligned) {
      console.log('\nNo repair needed: effective denomination breakdown already matches raw allocation items.');
      return;
    }

    if (!force) {
      // Guardrail: if delta is huge, require --force in addition to --apply.
      const absoluteNoteDelta = delta.noteDiffs.reduce((sum, row) => sum + Math.abs(row.diff), 0);
      if (absoluteNoteDelta > 500) {
        console.log('\nSafety stop: large note count delta detected. Re-run with --force if this is intentional.');
        return;
      }
    }

    if (!apply) {
      console.log('\nDry-run only. No database changes made. Re-run with --apply to create corrective DenominationAdjustment.');
      return;
    }

    const adjustment = await DenominationAdjustment.create({
      adjustmentDate: start,
      adjustedByName,
      before: {
        denominations: beforeDenominations,
        coins: effectiveCoins,
        total: beforeTotal
      },
      after: {
        denominations: afterDenominations,
        coins: rawCoins,
        total: afterTotal
      },
      remarks: `${remarks} [date=${date}]`
    });

    console.log('\nCorrective adjustment created successfully.');
    console.log(`Adjustment ID: ${adjustment._id}`);
    console.log(`Before Total: ${beforeTotal}`);
    console.log(`After Total: ${afterTotal}`);
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error('\nRepair script failed:', error.message);
  process.exit(1);
});
