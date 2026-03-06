/**
 * Backfill CreditLedger.managerName from CashCollection route info.
 *
 * For every CreditLedger entry that has a blank managerName + a collectionId,
 * we look up the CashCollection and derive the route/manager name from:
 *   1. creditAllocations[matching].mgr   (if present — new entries)
 *   2. collection → driverLoadId → pickListId → route
 *   3. collection → picklistCollection → route
 *   4. collection → dispatchId → routeName
 *
 * This does NOT use the Retailer table — it only uses CashCollection info.
 *
 * Run: node scripts/backfill-ledger-manager-names.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/mahavir-erp';

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected to DB');

  const CreditLedger = mongoose.connection.collection('creditledgers');
  const CashCollection = mongoose.connection.collection('cashcollections');
  const DriverLoads = mongoose.connection.collection('driverloads');
  const PickLists = mongoose.connection.collection('picklists');
  const DriverDispatches = mongoose.connection.collection('driverdispatches');

  // Find all ledger entries with blank/missing managerName that have a collectionId
  const blankEntries = await CreditLedger.find({
    $or: [
      { managerName: { $exists: false } },
      { managerName: null },
      { managerName: '' }
    ],
    collectionId: { $exists: true, $ne: null }
  }).toArray();

  console.log(`📋 Found ${blankEntries.length} CreditLedger entries with blank managerName`);

  let updated = 0;
  let skipped = 0;

  // Cache collections to avoid re-fetching
  const collectionCache = new Map();

  for (const entry of blankEntries) {
    try {
      const colId = entry.collectionId;
      let mgrName = '';

      // 1. Try to get from creditAllocations.mgr (matching by invoiceNumber + customerName)
      let col = collectionCache.get(colId.toString());
      if (!col) {
        col = await CashCollection.findOne({ _id: colId });
        if (col) collectionCache.set(colId.toString(), col);
      }
      if (!col) {
        skipped++;
        continue;
      }

      // Match by invoiceNumber + customerName in creditAllocations
      if (col.creditAllocations && col.creditAllocations.length > 0) {
        const match = col.creditAllocations.find(a =>
          a.invoiceNumber === entry.invoiceNumber && a.shopName === entry.customerName
        );
        if (match && match.mgr) {
          mgrName = match.mgr;
        }
      }

      // 2. If still blank, derive from collection route info
      if (!mgrName) {
        // Try driverLoadId → pickListId → route
        if (col.driverLoadId) {
          const load = await DriverLoads.findOne({ _id: col.driverLoadId });
          if (load) {
            if (load.route) {
              mgrName = load.route;
            } else if (load.pickListId) {
              const pl = await PickLists.findOne({ _id: load.pickListId });
              if (pl && pl.route) mgrName = pl.route;
            }
          }
        }
      }

      // 3. Try picklistCollection.route
      if (!mgrName && col.picklistCollection && col.picklistCollection.route) {
        mgrName = col.picklistCollection.route;
      }

      // 4. Try dispatchId → routeName
      if (!mgrName && col.dispatchId) {
        const dispatch = await DriverDispatches.findOne({ _id: col.dispatchId });
        if (dispatch && dispatch.routeName) mgrName = dispatch.routeName;
      }

      if (mgrName) {
        await CreditLedger.updateOne(
          { _id: entry._id },
          { $set: { managerName: mgrName } }
        );
        updated++;
        if (updated % 50 === 0) console.log(`  ... updated ${updated} so far`);
      } else {
        skipped++;
      }
    } catch (err) {
      console.error(`❌ Error processing entry ${entry._id}:`, err.message);
      skipped++;
    }
  }

  console.log(`\n✅ Done! Updated: ${updated}, Skipped: ${skipped}`);
  await mongoose.disconnect();
}

run().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
