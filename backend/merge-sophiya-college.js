/**
 * MIGRATION: Merge "SOPHIYA COLLEGE POLYTECHN" → "SOPHIYA COLLEGE"
 *
 * What this script does:
 *  1. Finds both Retailer documents.
 *  2. In every collection that references them (by ObjectId OR by stored name),
 *     replaces POLYTECHN references with SOPHIYA COLLEGE.
 *  3. Merges the CreditManagement summary record (balances + transactions).
 *  4. Recalculates running balances in RetailerCreditLedger for SOPHIYA COLLEGE.
 *  5. Deletes the SOPHIYA COLLEGE POLYTECHN Retailer document.
 *
 * Run:  node merge-sophiya-college.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

// ── Models ─────────────────────────────────────────────────────────────────────
import Retailer from './src/models/Retailer.js';
import Sale from './src/models/Sale.js';
import ChequeManagement from './src/models/ChequeManagement.js';
import CashManagement from './src/models/CashManagement.js';
import RetailerCreditLedger from './src/models/RetailerCreditLedger.js';
import CounterSale from './src/models/CounterSale.js';
import CreditManagement from './src/models/CreditManagement.js';
import CreditLedger from './src/models/CreditLedger.js';
import DriverLoad from './src/models/DriverLoad.js';
import CashCollection from './src/models/CashCollection.js';
import CounterSaleCustomer from './src/models/CounterSaleCustomer.js';
import ManualCashEntry from './src/models/ManualCashEntry.js';

dotenv.config();

// ── Helpers ────────────────────────────────────────────────────────────────────
const log  = (msg)       => console.log(`  ✅  ${msg}`);
const warn = (msg)       => console.warn(`  ⚠️   ${msg}`);
const esc  = (str)       => str.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');
const nameRegex = (name) => new RegExp(`^${esc(name)}$`, 'i');

// ── Main ───────────────────────────────────────────────────────────────────────
async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
  await mongoose.connect(uri);
  console.log('\n🔌 Connected to MongoDB\n');

  // ── 1.  Lookup both retailers ──────────────────────────────────────────────
  const keep = await Retailer.findOne({ name: nameRegex('SOPHIYA COLLEGE') }).lean();
  const drop = await Retailer.findOne({ name: nameRegex('SOPHIYA COLLEGE POLYTECHN') }).lean();

  if (!keep) {
    console.error('❌  "SOPHIYA COLLEGE" not found in Retailer collection. Aborting.');
    process.exit(1);
  }
  if (!drop) {
    warn('"SOPHIYA COLLEGE POLYTECHN" not found — may have already been merged.');
    process.exit(0);
  }

  const keepId   = keep._id;   // target
  const dropId   = drop._id;   // source to remove
  const keepName = 'SOPHIYA COLLEGE';
  const dropName = drop.name;  // actual stored name (may differ slightly)

  console.log(`🎯  KEEP  → ${keepName}  (${keepId})`);
  console.log(`🗑️   DROP  → ${dropName}  (${dropId})\n`);

  // ── 2.  Sale ───────────────────────────────────────────────────────────────
  const saleRes = await Sale.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`Sale: updated ${saleRes.modifiedCount} records (retailerId)`);

  // ── 3.  ChequeManagement ──────────────────────────────────────────────────
  const chequeRes = await ChequeManagement.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId, retailerName: keepName } }
  );
  log(`ChequeManagement: updated ${chequeRes.modifiedCount} records (retailerId + retailerName)`);

  // Also fix any that stored by name only
  const chequeNameRes = await ChequeManagement.updateMany(
    { retailerName: nameRegex(dropName) },
    { $set: { retailerName: keepName } }
  );
  if (chequeNameRes.modifiedCount) log(`ChequeManagement: fixed ${chequeNameRes.modifiedCount} by name`);

  // ── 4.  CashManagement ────────────────────────────────────────────────────
  const cashMgmtRes = await CashManagement.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`CashManagement: updated ${cashMgmtRes.modifiedCount} records`);

  // ── 5.  RetailerCreditLedger ──────────────────────────────────────────────
  const rclRes = await RetailerCreditLedger.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId, retailerName: keepName } }
  );
  log(`RetailerCreditLedger: updated ${rclRes.modifiedCount} entries`);

  // ── 6.  CounterSale ───────────────────────────────────────────────────────
  const csRes = await CounterSale.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`CounterSale: updated ${csRes.modifiedCount} records`);

  // ── 7.  CreditLedger  (transaction log — polymorphic) ─────────────────────
  const clIdRes = await CreditLedger.updateMany(
    { customerId: dropId, customerType: 'Retailer' },
    { $set: { customerId: keepId, customerName: keepName } }
  );
  log(`CreditLedger (by ID): updated ${clIdRes.modifiedCount} entries`);

  // Catch any that were denormalised by name but ID was missing
  const clNameRes = await CreditLedger.updateMany(
    { customerName: nameRegex(dropName), customerType: 'Retailer', customerId: { $exists: false } },
    { $set: { customerId: keepId, customerName: keepName } }
  );
  if (clNameRes.modifiedCount) log(`CreditLedger (name-only): fixed ${clNameRes.modifiedCount}`);

  // ── 8.  CreditManagement  ─────────────────────────────────────────────────
  //  CreditManagement has a unique index on {partyType, partyId}, so there is
  //  exactly ONE summary document per party. We must MERGE, not reassign.
  //  8b. Merge the two SUMMARY records (one per party)
  const keepCM = await CreditManagement.findOne({ partyId: keepId, partyType: 'Retailer' });
  const dropCM = await CreditManagement.findOne({ partyId: dropId, partyType: 'Retailer' });

  if (dropCM) {
    if (keepCM) {
      // Merge totals
      const newGiven    = (keepCM.totalCreditGiven    || 0) + (dropCM.totalCreditGiven    || 0);
      const newReceived = (keepCM.totalPaymentReceived|| 0) + (dropCM.totalPaymentReceived|| 0);
      const newBalance  = newGiven - newReceived;

      // Merge transaction sub-arrays
      const mergedTx = [
        ...(keepCM.transactions || []),
        ...(dropCM.transactions || [])
      ].sort((a, b) => new Date(a.date) - new Date(b.date));

      keepCM.totalCreditGiven     = newGiven;
      keepCM.totalPaymentReceived = newReceived;
      keepCM.outstandingBalance   = newBalance;
      keepCM.transactions         = mergedTx;
      keepCM.creditStatus         = newBalance <= 0 ? 'Cleared'
                                   : newBalance > (keepCM.creditLimit || 0) && keepCM.creditLimit > 0
                                     ? 'Exceeded' : 'Active';
      await keepCM.save();
      log(`CreditManagement: merged POLYTECHN balances into SOPHIYA COLLEGE (outstanding now ₹${newBalance})`);

      await CreditManagement.deleteOne({ _id: dropCM._id });
      log(`CreditManagement: deleted POLYTECHN summary record`);
    } else {
      // No keep record exists yet — just re-assign the drop record
      dropCM.partyId   = keepId;
      dropCM.partyName = keepName;
      await dropCM.save();
      log(`CreditManagement: re-assigned POLYTECHN summary record to SOPHIYA COLLEGE`);
    }
  } else {
    warn(`CreditManagement: no summary record found for POLYTECHN`);
  }

  // ── 9.  DriverLoad (manualProducts sub-array) ─────────────────────────────
  const dlRes = await DriverLoad.updateMany(
    { 'manualProducts.partyId': dropId, 'manualProducts.partyType': 'Retailer' },
    {
      $set: {
        'manualProducts.$[elem].partyId':   keepId,
        'manualProducts.$[elem].partyName': keepName
      }
    },
    { arrayFilters: [{ 'elem.partyId': dropId }] }
  );
  log(`DriverLoad.manualProducts: updated ${dlRes.modifiedCount} driver load entries`);

  // ── 10.  CashCollection  ─────────────────────────────────────────────────
  //  Allocation sub-arrays: cashAllocations, chequeAllocations, creditAllocations,
  //  previousCredits, creditReceivedAllocations, bounceReceivedAllocations all use
  //  { shopId: ObjectId, shopName: String } pattern.
  //  Nested cheque arrays (creditReceived.cheques, bounceReceived.cheques) only store partyName.

  const ccAllocArrays = [
    'cashAllocations',
    'chequeAllocations',
    'creditAllocations',
    'previousCredits',
    'creditReceivedAllocations',
    'bounceReceivedAllocations',
  ];

  for (const arr of ccAllocArrays) {
    const res = await CashCollection.updateMany(
      { [`${arr}.shopId`]: dropId },
      {
        $set: {
          [`${arr}.$[elem].shopId`]:   keepId,
          [`${arr}.$[elem].shopName`]: keepName
        }
      },
      { arrayFilters: [{ 'elem.shopId': dropId }] }
    );
    if (res.modifiedCount) log(`CashCollection.${arr} (by shopId): updated ${res.modifiedCount} docs`);

    // Also fix denormalised name where shopId is null/missing
    const resName = await CashCollection.updateMany(
      { [`${arr}.shopName`]: nameRegex(dropName) },
      { $set: { [`${arr}.$[elem].shopName`]: keepName } },
      { arrayFilters: [{ 'elem.shopName': nameRegex(dropName) }] }
    );
    if (resName.modifiedCount) log(`CashCollection.${arr} (by shopName): updated ${resName.modifiedCount} docs`);
  }

  // bounceReceivedAllocations also has `customerName`
  const bounceCustomerRes = await CashCollection.updateMany(
    { 'bounceReceivedAllocations.customerName': nameRegex(dropName) },
    { $set: { 'bounceReceivedAllocations.$[elem].customerName': keepName } },
    { arrayFilters: [{ 'elem.customerName': nameRegex(dropName) }] }
  );
  if (bounceCustomerRes.modifiedCount) log(`CashCollection.bounceReceivedAllocations.customerName: updated ${bounceCustomerRes.modifiedCount} docs`);

  // creditReceived.cheques and bounceReceived.cheques — partyName only
  for (const path of ['creditReceived.cheques', 'bounceReceived.cheques']) {
    const res = await CashCollection.updateMany(
      { [`${path}.partyName`]: nameRegex(dropName) },
      { $set: { [`${path}.$[elem].partyName`]: keepName } },
      { arrayFilters: [{ 'elem.partyName': nameRegex(dropName) }] }
    );
    if (res.modifiedCount) log(`CashCollection.${path} (by partyName): updated ${res.modifiedCount} docs`);
  }

  // manualProductsCollection.productsDelivered partyName
  const ccMpRes = await CashCollection.updateMany(
    { 'manualProductsCollection.productsDelivered.partyName': nameRegex(dropName) },
    { $set: { 'manualProductsCollection.productsDelivered.$[elem].partyName': keepName } },
    { arrayFilters: [{ 'elem.partyName': nameRegex(dropName) }] }
  );
  if (ccMpRes.modifiedCount) log(`CashCollection.manualProductsCollection.productsDelivered: updated ${ccMpRes.modifiedCount} docs`);

  // creditPayments[].customerName
  const ccCpRes = await CashCollection.updateMany(
    { 'creditPayments.customerName': nameRegex(dropName) },
    { $set: { 'creditPayments.$[elem].customerName': keepName } },
    { arrayFilters: [{ 'elem.customerName': nameRegex(dropName) }] }
  );
  if (ccCpRes.modifiedCount) log(`CashCollection.creditPayments: updated ${ccCpRes.modifiedCount} docs`);

  // top-level legacy fields: creditCustomerName, customerName
  const ccTopRes = await CashCollection.updateMany(
    { creditCustomerName: nameRegex(dropName) },
    { $set: { creditCustomerName: keepName } }
  );
  if (ccTopRes.modifiedCount) log(`CashCollection.creditCustomerName: updated ${ccTopRes.modifiedCount} docs`);

  // ── 11.  CounterSaleCustomer (originalCustomerId) ─────────────────────────
  const cscRes = await CounterSaleCustomer.updateMany(
    { originalCustomerId: dropId, originalCustomerType: 'Retailer' },
    { $set: { originalCustomerId: keepId } }
  );
  log(`CounterSaleCustomer: updated ${cscRes.modifiedCount} records`);

  // ── 12.  ManualCashEntry (name-only reference) ────────────────────────────
  const mceRes = await ManualCashEntry.updateMany(
    { customerName: nameRegex(dropName) },
    { $set: { customerName: keepName } }
  );
  log(`ManualCashEntry: updated ${mceRes.modifiedCount} entries`);

  // ── 13.  Recalculate RetailerCreditLedger running balances for SOPHIYA COLLEGE
  //  After merging, running balances need to be recomputed in date order.
  const allEntries = await RetailerCreditLedger
    .find({ retailerId: keepId })
    .sort({ createdAt: 1 })
    .lean();

  let running = 0;
  for (const entry of allEntries) {
    if (['Credit Given'].includes(entry.transactionType)) {
      running += entry.amount;
    } else {
      running -= entry.amount;
    }
    await RetailerCreditLedger.findByIdAndUpdate(entry._id, { runningBalance: running });
  }
  log(`RetailerCreditLedger: recomputed running balance across ${allEntries.length} entries (final = ₹${running})`);

  // ── 14.  Update Retailer.totalCreditBalance for SOPHIYA COLLEGE ───────────
  const newTotal = (keep.totalCreditBalance || 0) + (drop.totalCreditBalance || 0);
  await Retailer.findByIdAndUpdate(keepId, { totalCreditBalance: newTotal });
  log(`Retailer.totalCreditBalance updated → ₹${newTotal}`);

  // ── 15.  Delete the duplicate retailer ───────────────────────────────────
  await Retailer.findByIdAndDelete(dropId);
  log(`Retailer: deleted "${dropName}" (${dropId})\n`);

  // ── Done ──────────────────────────────────────────────────────────────────
  console.log('🎉  Merge complete! All data from "SOPHIYA COLLEGE POLYTECHN"');
  console.log('    has been reassigned to "SOPHIYA COLLEGE".\n');

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('\n❌  Migration failed:', err);
  mongoose.disconnect();
  process.exit(1);
});
