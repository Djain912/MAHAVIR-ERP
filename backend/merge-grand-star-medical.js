/**
 * MIGRATION: Merge "GRAND STAR MEDICAL" → "GRAND STAR PLUS MEDICAL"
 *
 * Run:  node merge-grand-star-medical.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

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

const log = (msg) => console.log(`  ✅  ${msg}`);
const warn = (msg) => console.warn(`  ⚠️   ${msg}`);
const esc = (str) => str.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');
const nameRegex = (name) => new RegExp(`^${esc(name)}$`, 'i');

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';
  await mongoose.connect(uri);
  console.log('\n🔌 Connected to MongoDB\n');

  const keepName = 'GRAND STAR PLUS MEDICAL';
  const dropSearchName = 'GRAND STAR MEDICAL';

  const keep = await Retailer.findOne({ name: nameRegex(keepName) }).lean();
  const drop = await Retailer.findOne({ name: nameRegex(dropSearchName) }).lean();

  if (!keep) {
    console.error(`❌  "${keepName}" not found in Retailer collection. Aborting.`);
    process.exit(1);
  }
  if (!drop) {
    warn(`"${dropSearchName}" not found — may have already been merged.`);
    process.exit(0);
  }

  const keepId = keep._id;
  const dropId = drop._id;
  const dropName = drop.name;

  console.log(`🎯  KEEP  → ${keepName}  (${keepId})`);
  console.log(`🗑️   DROP  → ${dropName}  (${dropId})\n`);

  const saleRes = await Sale.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`Sale: updated ${saleRes.modifiedCount} records (retailerId)`);

  const chequeRes = await ChequeManagement.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId, retailerName: keepName } }
  );
  log(`ChequeManagement: updated ${chequeRes.modifiedCount} records (retailerId + retailerName)`);

  const chequeNameRes = await ChequeManagement.updateMany(
    { retailerName: nameRegex(dropName) },
    { $set: { retailerName: keepName } }
  );
  if (chequeNameRes.modifiedCount) log(`ChequeManagement: fixed ${chequeNameRes.modifiedCount} by name`);

  const cashMgmtRes = await CashManagement.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`CashManagement: updated ${cashMgmtRes.modifiedCount} records`);

  const rclRes = await RetailerCreditLedger.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId, retailerName: keepName } }
  );
  log(`RetailerCreditLedger: updated ${rclRes.modifiedCount} entries`);

  const csRes = await CounterSale.updateMany(
    { retailerId: dropId },
    { $set: { retailerId: keepId } }
  );
  log(`CounterSale: updated ${csRes.modifiedCount} records`);

  const clIdRes = await CreditLedger.updateMany(
    { customerId: dropId, customerType: 'Retailer' },
    { $set: { customerId: keepId, customerName: keepName } }
  );
  log(`CreditLedger (by ID): updated ${clIdRes.modifiedCount} entries`);

  const clNameRes = await CreditLedger.updateMany(
    { customerName: nameRegex(dropName), customerType: 'Retailer', customerId: { $exists: false } },
    { $set: { customerId: keepId, customerName: keepName } }
  );
  if (clNameRes.modifiedCount) log(`CreditLedger (name-only): fixed ${clNameRes.modifiedCount}`);

  const keepCM = await CreditManagement.findOne({ partyId: keepId, partyType: 'Retailer' });
  const dropCM = await CreditManagement.findOne({ partyId: dropId, partyType: 'Retailer' });

  if (dropCM) {
    if (keepCM) {
      const newGiven = (keepCM.totalCreditGiven || 0) + (dropCM.totalCreditGiven || 0);
      const newReceived = (keepCM.totalPaymentReceived || 0) + (dropCM.totalPaymentReceived || 0);
      const newBalance = newGiven - newReceived;

      const mergedTx = [
        ...(keepCM.transactions || []),
        ...(dropCM.transactions || [])
      ].sort((a, b) => new Date(a.date) - new Date(b.date));

      keepCM.totalCreditGiven = newGiven;
      keepCM.totalPaymentReceived = newReceived;
      keepCM.outstandingBalance = newBalance;
      keepCM.transactions = mergedTx;
      keepCM.creditStatus = newBalance <= 0 ? 'Cleared'
        : newBalance > (keepCM.creditLimit || 0) && keepCM.creditLimit > 0
          ? 'Exceeded' : 'Active';
      keepCM.partyName = keepName;
      await keepCM.save();
      log(`CreditManagement: merged balances into ${keepName} (outstanding now ₹${newBalance})`);

      await CreditManagement.deleteOne({ _id: dropCM._id });
      log(`CreditManagement: deleted ${dropName} summary record`);
    } else {
      dropCM.partyId = keepId;
      dropCM.partyName = keepName;
      await dropCM.save();
      log(`CreditManagement: re-assigned ${dropName} summary record to ${keepName}`);
    }
  } else {
    warn(`CreditManagement: no summary record found for ${dropName}`);
  }

  const dlRes = await DriverLoad.updateMany(
    { 'manualProducts.partyId': dropId, 'manualProducts.partyType': 'Retailer' },
    {
      $set: {
        'manualProducts.$[elem].partyId': keepId,
        'manualProducts.$[elem].partyName': keepName
      }
    },
    { arrayFilters: [{ 'elem.partyId': dropId }] }
  );
  log(`DriverLoad.manualProducts: updated ${dlRes.modifiedCount} driver load entries`);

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
          [`${arr}.$[elem].shopId`]: keepId,
          [`${arr}.$[elem].shopName`]: keepName
        }
      },
      { arrayFilters: [{ 'elem.shopId': dropId }] }
    );
    if (res.modifiedCount) log(`CashCollection.${arr} (by shopId): updated ${res.modifiedCount} docs`);

    const resName = await CashCollection.updateMany(
      { [`${arr}.shopName`]: nameRegex(dropName) },
      { $set: { [`${arr}.$[elem].shopName`]: keepName } },
      { arrayFilters: [{ 'elem.shopName': nameRegex(dropName) }] }
    );
    if (resName.modifiedCount) log(`CashCollection.${arr} (by shopName): updated ${resName.modifiedCount} docs`);
  }

  const bounceCustomerRes = await CashCollection.updateMany(
    { 'bounceReceivedAllocations.customerName': nameRegex(dropName) },
    { $set: { 'bounceReceivedAllocations.$[elem].customerName': keepName } },
    { arrayFilters: [{ 'elem.customerName': nameRegex(dropName) }] }
  );
  if (bounceCustomerRes.modifiedCount) log(`CashCollection.bounceReceivedAllocations.customerName: updated ${bounceCustomerRes.modifiedCount} docs`);

  for (const path of ['creditReceived.cheques', 'bounceReceived.cheques']) {
    const res = await CashCollection.updateMany(
      { [`${path}.partyName`]: nameRegex(dropName) },
      { $set: { [`${path}.$[elem].partyName`]: keepName } },
      { arrayFilters: [{ 'elem.partyName': nameRegex(dropName) }] }
    );
    if (res.modifiedCount) log(`CashCollection.${path} (by partyName): updated ${res.modifiedCount} docs`);
  }

  const ccMpRes = await CashCollection.updateMany(
    { 'manualProductsCollection.productsDelivered.partyName': nameRegex(dropName) },
    { $set: { 'manualProductsCollection.productsDelivered.$[elem].partyName': keepName } },
    { arrayFilters: [{ 'elem.partyName': nameRegex(dropName) }] }
  );
  if (ccMpRes.modifiedCount) log(`CashCollection.manualProductsCollection.productsDelivered: updated ${ccMpRes.modifiedCount} docs`);

  const ccCpRes = await CashCollection.updateMany(
    { 'creditPayments.customerName': nameRegex(dropName) },
    { $set: { 'creditPayments.$[elem].customerName': keepName } },
    { arrayFilters: [{ 'elem.customerName': nameRegex(dropName) }] }
  );
  if (ccCpRes.modifiedCount) log(`CashCollection.creditPayments: updated ${ccCpRes.modifiedCount} docs`);

  const ccTopRes = await CashCollection.updateMany(
    { creditCustomerName: nameRegex(dropName) },
    { $set: { creditCustomerName: keepName } }
  );
  if (ccTopRes.modifiedCount) log(`CashCollection.creditCustomerName: updated ${ccTopRes.modifiedCount} docs`);

  const cscRes = await CounterSaleCustomer.updateMany(
    { originalCustomerId: dropId, originalCustomerType: 'Retailer' },
    { $set: { originalCustomerId: keepId } }
  );
  log(`CounterSaleCustomer: updated ${cscRes.modifiedCount} records`);

  const mceRes = await ManualCashEntry.updateMany(
    { customerName: nameRegex(dropName) },
    { $set: { customerName: keepName } }
  );
  log(`ManualCashEntry: updated ${mceRes.modifiedCount} entries`);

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

  const newTotal = (keep.totalCreditBalance || 0) + (drop.totalCreditBalance || 0);
  await Retailer.findByIdAndUpdate(keepId, { totalCreditBalance: newTotal, name: keepName });
  log(`Retailer.totalCreditBalance updated → ₹${newTotal}`);

  await Retailer.findByIdAndDelete(dropId);
  log(`Retailer: deleted "${dropName}" (${dropId})\n`);

  console.log(`🎉  Merge complete! All data from "${dropName}"`);
  console.log(`    has been reassigned to "${keepName}".\n`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('\n❌  Migration failed:', err);
  await mongoose.disconnect();
  process.exit(1);
});
