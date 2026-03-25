/**
 * Backfill old Credit Management cash payments into CashCollection commonCollection fields.
 *
 * Why:
 * Older credit cash payments were stored in `creditPayments` / root totals but not always
 * in `commonCollection.creditReceivedCash*`, so they don't appear in some cash collection views.
 *
 * What this script does:
 * - Reads collections that contain `creditPayments`
 * - Recomputes credit-received cash totals + denomination aggregates from `creditPayments`
 * - Writes to:
 *   - commonCollection.creditReceivedCash
 *   - commonCollection.creditReceivedCashDenominations
 *   - commonCollection.creditReceivedCashCoins
 *   - commonCollection.totalCreditReceived
 *   - commonCollection.combinedCashDenominations / combinedCashCoins / combinedCashTotal
 * - Backfills `creditReceivedAllocations` only when missing/empty
 *
 * Safe behavior:
 * - Idempotent: repeated runs produce the same values
 * - Dry-run by default
 *
 * Run:
 *   node scripts/backfill-credit-cash-collections.js
 *   node scripts/backfill-credit-cash-collections.js --apply
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import CashCollection from '../src/models/CashCollection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const APPLY = process.argv.includes('--apply');

const normalizeDenominations = (arr = []) => {
  return [...(arr || [])]
    .map((d) => ({
      noteValue: Number(d?.noteValue || 0),
      noteCount: Number(d?.noteCount || 0),
      totalValue: Number(d?.totalValue || 0)
    }))
    .filter((d) => d.noteValue > 0 && d.noteCount >= 0 && d.totalValue >= 0)
    .sort((a, b) => a.noteValue - b.noteValue);
};

const mergeDenominations = (base = [], add = []) => {
  const merged = normalizeDenominations(base).map((d) => ({ ...d }));

  for (const item of normalizeDenominations(add)) {
    const existing = merged.find((d) => d.noteValue === item.noteValue);
    if (existing) {
      existing.noteCount += item.noteCount;
      existing.totalValue += item.totalValue;
    } else {
      merged.push({ ...item });
    }
  }

  return merged.sort((a, b) => a.noteValue - b.noteValue);
};

const computeFromCreditPayments = (creditPayments = []) => {
  let creditCash = 0;
  let coins = 0;
  let denoms = [];

  for (const payment of creditPayments) {
    const amount = Number(payment?.amount || 0);
    const paymentCoins = Number(payment?.coins || 0);
    const paymentDenoms = normalizeDenominations(payment?.denominations || []);

    if (amount > 0) {
      creditCash += amount;
    }
    if (paymentCoins > 0) {
      coins += paymentCoins;
    }
    denoms = mergeDenominations(denoms, paymentDenoms);
  }

  return {
    creditCash,
    coins,
    denoms
  };
};

const sameDenominations = (a = [], b = []) => {
  const na = JSON.stringify(normalizeDenominations(a));
  const nb = JSON.stringify(normalizeDenominations(b));
  return na === nb;
};

const buildAllocationsFromCreditPayments = (creditPayments = []) => {
  const allocations = [];

  for (const payment of creditPayments) {
    const amount = Number(payment?.amount || 0);
    if (amount <= 0) continue;

    allocations.push({
      shopId: null,
      shopName: payment?.customerName || '',
      shopType: ['Retailer', 'Wholesaler', 'Other'].includes(payment?.customerType) ? payment.customerType : 'Other',
      cashAmount: amount,
      chequeAmount: 0,
      invoiceNumber: payment?.invoiceNumber || '',
      previousCreditAmount: 0,
      remarks: payment?.description || 'Backfilled from creditPayments'
    });
  }

  return allocations;
};

const main = async () => {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGODB_URI / MONGO_URI is not configured in backend/.env');

  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '⚠️ LIVE MODE (--apply): writing backfill changes\n' : '🧪 DRY RUN: no writes\n');

  const collections = await CashCollection.find({
    'creditPayments.0': { $exists: true }
  });

  const summary = {
    scanned: collections.length,
    withCreditPayments: 0,
    wouldUpdate: 0,
    updated: 0,
    skippedNoChange: 0,
    errors: []
  };

  for (const collection of collections) {
    try {
      const creditPayments = collection.creditPayments || [];
      if (!creditPayments.length) continue;

      summary.withCreditPayments += 1;

      const { creditCash, coins, denoms } = computeFromCreditPayments(creditPayments);
      const bounceCash = Number(collection.commonCollection?.bounceReceivedCash || 0);
      const bounceCoins = Number(collection.commonCollection?.bounceReceivedCashCoins || 0);
      const bounceDenoms = normalizeDenominations(collection.commonCollection?.bounceReceivedCashDenominations || []);

      const combinedDenoms = mergeDenominations(denoms, bounceDenoms);
      const combinedCoins = coins + bounceCoins;
      const combinedCashTotal = creditCash + bounceCash;

      const current = collection.commonCollection || {};
      const currentAllocations = collection.creditReceivedAllocations || [];
      const needsAllocationsBackfill = currentAllocations.length === 0;

      const changed = (
        Number(current.creditReceivedCash || 0) !== creditCash ||
        Number(current.creditReceivedCashCoins || 0) !== coins ||
        Number(current.totalCreditReceived || 0) !== (creditCash + Number(current.creditReceivedCheque || 0)) ||
        Number(current.combinedCashCoins || 0) !== combinedCoins ||
        Number(current.combinedCashTotal || 0) !== combinedCashTotal ||
        !sameDenominations(current.creditReceivedCashDenominations || [], denoms) ||
        !sameDenominations(current.combinedCashDenominations || [], combinedDenoms) ||
        needsAllocationsBackfill
      );

      if (!changed) {
        summary.skippedNoChange += 1;
        continue;
      }

      summary.wouldUpdate += 1;

      if (APPLY) {
        if (!collection.commonCollection) collection.commonCollection = {};

        collection.commonCollection.creditReceivedCash = creditCash;
        collection.commonCollection.creditReceivedCashCoins = coins;
        collection.commonCollection.creditReceivedCashDenominations = denoms;
        collection.commonCollection.totalCreditReceived = creditCash + Number(collection.commonCollection.creditReceivedCheque || 0);

        collection.commonCollection.combinedCashCoins = combinedCoins;
        collection.commonCollection.combinedCashDenominations = combinedDenoms;
        collection.commonCollection.combinedCashTotal = combinedCashTotal;

        // Legacy top-level mirrors (used in some old reports)
        collection.creditReceivedCash = creditCash;

        if (needsAllocationsBackfill) {
          collection.creditReceivedAllocations = buildAllocationsFromCreditPayments(creditPayments);
        }

        collection.markModified('commonCollection');
        collection.markModified('creditReceivedAllocations');
        await collection.save();
        summary.updated += 1;
      }

      console.log(`${APPLY ? '✅ Updated' : '🧪 Would update'} collection ${collection._id} | CreditCash: ₹${creditCash.toLocaleString('en-IN')}`);
    } catch (error) {
      summary.errors.push({ collectionId: String(collection?._id || ''), error: error.message });
      console.error(`❌ ${collection?._id}: ${error.message}`);
    }
  }

  console.log('\n================ BACKFILL SUMMARY ================');
  console.log(`Collections scanned: ${summary.scanned}`);
  console.log(`With creditPayments: ${summary.withCreditPayments}`);
  console.log(`${APPLY ? 'Updated' : 'Would update'}: ${summary.wouldUpdate}`);
  console.log(`No change needed: ${summary.skippedNoChange}`);
  console.log(`Errors: ${summary.errors.length}`);

  if (summary.errors.length) {
    console.log('\n-- Errors --');
    summary.errors.forEach((item) => {
      console.log(`• ${item.collectionId}: ${item.error}`);
    });
  }

  if (!APPLY) {
    console.log('\nRun with --apply to write backfill changes:');
    console.log('node scripts/backfill-credit-cash-collections.js --apply');
  }

  await mongoose.disconnect();
  console.log('\n✅ Done');
};

main().catch(async (error) => {
  console.error('❌ Backfill failed:', error.message);
  try {
    await mongoose.disconnect();
  } catch (_) {
    // ignore
  }
  process.exit(1);
});
