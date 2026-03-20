import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import Retailer from '../src/models/Retailer.js';
import Sale from '../src/models/Sale.js';
import ChequeManagement from '../src/models/ChequeManagement.js';
import CashManagement from '../src/models/CashManagement.js';
import CashCollection from '../src/models/CashCollection.js';
import CreditManagement from '../src/models/CreditManagement.js';
import CreditLedger from '../src/models/CreditLedger.js';
import RetailerCreditLedger from '../src/models/RetailerCreditLedger.js';
import CounterSale from '../src/models/CounterSale.js';
import CounterSaleCustomer from '../src/models/CounterSaleCustomer.js';
import DriverLoad from '../src/models/DriverLoad.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const args = process.argv.slice(2);

const getArg = (name) => {
  const index = args.findIndex((arg) => arg === name);
  if (index === -1) return undefined;
  return args[index + 1];
};

const hasFlag = (name) => args.includes(name);

const fromName = getArg('--from');
const toName = getArg('--to');
const shouldExecute = hasFlag('--execute');

if (!fromName || !toName) {
  console.error('❌ Usage: node scripts/merge-retailer-records.js --from "CAFÉ LEOPOLD" --to "Cafe Leopold" [--execute]');
  process.exit(1);
}

if (fromName === toName) {
  console.error('❌ Source and target retailer names are same.');
  process.exit(1);
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findRetailerByName = async (name) => {
  let retailer = await Retailer.findOne({ name }).lean();
  if (retailer) return retailer;

  retailer = await Retailer.findOne({
    name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' }
  }).lean();

  return retailer;
};

const getSummaryCounts = async (sourceRetailerId) => {
  const sourceId = new mongoose.Types.ObjectId(sourceRetailerId);

  const [
    sales,
    cheques,
    cashManagement,
    creditMgmt,
    creditLedger,
    retailerCreditLedger,
    counterSales,
    counterCustomers,
    driverLoads,
    ccCashAlloc,
    ccChequeAlloc,
    ccCreditAlloc,
    ccPrevCredits,
    ccCreditReceived,
    ccBounceReceived
  ] = await Promise.all([
    Sale.countDocuments({ retailerId: sourceId }),
    ChequeManagement.countDocuments({ retailerId: sourceId }),
    CashManagement.countDocuments({ retailerId: sourceId }),
    CreditManagement.countDocuments({ partyType: 'Retailer', partyId: sourceId }),
    CreditLedger.countDocuments({ customerType: 'Retailer', customerId: sourceId }),
    RetailerCreditLedger.countDocuments({ retailerId: sourceId }),
    CounterSale.countDocuments({ customerType: 'Retailer', retailerId: sourceId }),
    CounterSaleCustomer.countDocuments({ originalCustomerType: 'Retailer', originalCustomerId: sourceId }),
    DriverLoad.countDocuments({
      manualProducts: {
        $elemMatch: {
          partyType: 'Retailer',
          partyId: sourceId
        }
      }
    }),
    CashCollection.countDocuments({ 'cashAllocations.shopId': sourceId }),
    CashCollection.countDocuments({ 'chequeAllocations.shopId': sourceId }),
    CashCollection.countDocuments({ 'creditAllocations.shopId': sourceId }),
    CashCollection.countDocuments({ 'previousCredits.shopId': sourceId }),
    CashCollection.countDocuments({ 'creditReceivedAllocations.shopId': sourceId }),
    CashCollection.countDocuments({ 'bounceReceivedAllocations.shopId': sourceId })
  ]);

  return {
    sales,
    cheques,
    cashManagement,
    creditMgmt,
    creditLedger,
    retailerCreditLedger,
    counterSales,
    counterCustomers,
    driverLoads,
    cashCollectionArrays: {
      cashAllocations: ccCashAlloc,
      chequeAllocations: ccChequeAlloc,
      creditAllocations: ccCreditAlloc,
      previousCredits: ccPrevCredits,
      creditReceivedAllocations: ccCreditReceived,
      bounceReceivedAllocations: ccBounceReceived
    }
  };
};

const mergeCreditManagement = async ({ sourceRetailerId, targetRetailerId, targetRetailerName, session }) => {
  const sourceId = new mongoose.Types.ObjectId(sourceRetailerId);
  const targetId = new mongoose.Types.ObjectId(targetRetailerId);

  const sourceDoc = await CreditManagement.findOne({ partyType: 'Retailer', partyId: sourceId }).session(session);
  const targetDoc = await CreditManagement.findOne({ partyType: 'Retailer', partyId: targetId }).session(session);

  if (!sourceDoc) {
    if (targetDoc) {
      targetDoc.partyName = targetRetailerName;
      await targetDoc.save({ session });
    }
    return { merged: false, sourceFound: false };
  }

  if (!targetDoc) {
    sourceDoc.partyId = targetId;
    sourceDoc.partyName = targetRetailerName;
    await sourceDoc.save({ session });
    return { merged: true, sourceFound: true, mode: 'moved-source' };
  }

  targetDoc.partyName = targetRetailerName;
  targetDoc.partyCode = targetDoc.partyCode || sourceDoc.partyCode;
  targetDoc.contactNumber = targetDoc.contactNumber || sourceDoc.contactNumber;
  targetDoc.address = targetDoc.address || sourceDoc.address;
  targetDoc.creditLimit = Math.max(targetDoc.creditLimit || 0, sourceDoc.creditLimit || 0);
  targetDoc.totalCreditGiven = (targetDoc.totalCreditGiven || 0) + (sourceDoc.totalCreditGiven || 0);
  targetDoc.totalPaymentReceived = (targetDoc.totalPaymentReceived || 0) + (sourceDoc.totalPaymentReceived || 0);
  targetDoc.advanceBalance = (targetDoc.advanceBalance || 0) + (sourceDoc.advanceBalance || 0);
  targetDoc.overdueAmount = (targetDoc.overdueAmount || 0) + (sourceDoc.overdueAmount || 0);
  targetDoc.daysPastDue = Math.max(targetDoc.daysPastDue || 0, sourceDoc.daysPastDue || 0);
  targetDoc.lastCreditDate = new Date(Math.max(
    new Date(targetDoc.lastCreditDate || 0).getTime(),
    new Date(sourceDoc.lastCreditDate || 0).getTime()
  ));
  targetDoc.lastPaymentDate = new Date(Math.max(
    new Date(targetDoc.lastPaymentDate || 0).getTime(),
    new Date(sourceDoc.lastPaymentDate || 0).getTime()
  ));
  targetDoc.transactions = [...(targetDoc.transactions || []), ...(sourceDoc.transactions || [])]
    .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

  await targetDoc.save({ session });
  await CreditManagement.deleteOne({ _id: sourceDoc._id }).session(session);

  return { merged: true, sourceFound: true, mode: 'combined-both' };
};

const rebuildRetailerCreditLedger = async ({ retailerId, retailerName, session }) => {
  const rows = await RetailerCreditLedger.find({ retailerId })
    .sort({ transactionDate: 1, createdAt: 1, _id: 1 })
    .session(session);

  let runningBalance = 0;
  const ops = [];

  for (const row of rows) {
    const amount = Number(row.amount || 0);
    const isCreditGiven = row.transactionType === 'Credit Given' || row.transactionType === 'Manual Adjustment';
    const balanceImpact = isCreditGiven ? amount : -amount;
    runningBalance += balanceImpact;

    ops.push({
      updateOne: {
        filter: { _id: row._id },
        update: {
          $set: {
            retailerName,
            balanceImpact,
            runningBalance
          }
        }
      }
    });
  }

  if (ops.length > 0) {
    await RetailerCreditLedger.bulkWrite(ops, { session });
  }

  return rows.length;
};

const rebuildCreditLedger = async ({ retailerId, retailerName, session }) => {
  const rows = await CreditLedger.find({
    customerType: 'Retailer',
    customerId: retailerId
  })
    .sort({ createdAt: 1, _id: 1 })
    .session(session);

  let runningBalance = 0;
  const ops = [];

  for (const row of rows) {
    const amount = Number(row.amount || 0);
    const previousBalance = runningBalance;
    runningBalance += amount;

    ops.push({
      updateOne: {
        filter: { _id: row._id },
        update: {
          $set: {
            customerName: retailerName,
            previousBalance,
            runningBalance
          }
        }
      }
    });
  }

  if (ops.length > 0) {
    await CreditLedger.bulkWrite(ops, { session });
  }

  return rows.length;
};

const runMerge = async ({ sourceRetailer, targetRetailer }) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const sourceId = sourceRetailer._id;
    const targetId = targetRetailer._id;
    const targetName = targetRetailer.name;

    const counters = {};

    const saleRes = await Sale.updateMany(
      { retailerId: sourceId },
      { $set: { retailerId: targetId } },
      { session }
    );
    counters.salesUpdated = saleRes.modifiedCount;

    const chequeRes = await ChequeManagement.updateMany(
      { retailerId: sourceId },
      { $set: { retailerId: targetId, retailerName: targetName } },
      { session }
    );
    counters.chequesUpdated = chequeRes.modifiedCount;

    const cashMgmtRes = await CashManagement.updateMany(
      { retailerId: sourceId },
      { $set: { retailerId: targetId } },
      { session }
    );
    counters.cashManagementUpdated = cashMgmtRes.modifiedCount;

    const creditLedgerRes = await CreditLedger.updateMany(
      { customerType: 'Retailer', customerId: sourceId },
      { $set: { customerId: targetId, customerName: targetName } },
      { session }
    );
    counters.creditLedgerUpdated = creditLedgerRes.modifiedCount;

    const retailerCreditLedgerRes = await RetailerCreditLedger.updateMany(
      { retailerId: sourceId },
      { $set: { retailerId: targetId, retailerName: targetName } },
      { session }
    );
    counters.retailerCreditLedgerUpdated = retailerCreditLedgerRes.modifiedCount;

    const counterSaleRes = await CounterSale.updateMany(
      { customerType: 'Retailer', retailerId: sourceId },
      { $set: { retailerId: targetId, customerName: targetName } },
      { session }
    );
    counters.counterSalesUpdated = counterSaleRes.modifiedCount;

    const counterCustomerRes = await CounterSaleCustomer.updateMany(
      { originalCustomerType: 'Retailer', originalCustomerId: sourceId },
      { $set: { originalCustomerId: targetId, name: targetName } },
      { session }
    );
    counters.counterCustomersUpdated = counterCustomerRes.modifiedCount;

    const driverLoadRes = await DriverLoad.updateMany(
      {
        manualProducts: {
          $elemMatch: {
            partyType: 'Retailer',
            partyId: sourceId
          }
        }
      },
      {
        $set: {
          'manualProducts.$[elem].partyId': targetId,
          'manualProducts.$[elem].partyName': targetName
        }
      },
      {
        session,
        arrayFilters: [
          {
            'elem.partyType': 'Retailer',
            'elem.partyId': sourceId
          }
        ]
      }
    );
    counters.driverLoadsUpdated = driverLoadRes.modifiedCount;

    const ccPaths = [
      'cashAllocations',
      'chequeAllocations',
      'creditAllocations',
      'previousCredits',
      'creditReceivedAllocations',
      'bounceReceivedAllocations'
    ];

    counters.cashCollectionUpdatedByPath = {};

    for (const pathName of ccPaths) {
      const res = await CashCollection.updateMany(
        {
          [`${pathName}.shopId`]: sourceId
        },
        {
          $set: {
            [`${pathName}.$[elem].shopId`]: targetId,
            [`${pathName}.$[elem].shopName`]: targetName
          }
        },
        {
          session,
          arrayFilters: [{ 'elem.shopId': sourceId }]
        }
      );
      counters.cashCollectionUpdatedByPath[pathName] = res.modifiedCount;
    }

    const creditMergeResult = await mergeCreditManagement({
      sourceRetailerId: sourceId,
      targetRetailerId: targetId,
      targetRetailerName: targetName,
      session
    });
    counters.creditManagement = creditMergeResult;

    counters.rebuiltRetailerCreditLedgerRows = await rebuildRetailerCreditLedger({
      retailerId: targetId,
      retailerName: targetName,
      session
    });

    counters.rebuiltCreditLedgerRows = await rebuildCreditLedger({
      retailerId: targetId,
      retailerName: targetName,
      session
    });

    const targetCredit = await CreditManagement.findOne({
      partyType: 'Retailer',
      partyId: targetId
    }).session(session);

    if (targetCredit) {
      await Retailer.updateOne(
        { _id: targetId },
        {
          $set: {
            name: targetName,
            totalCreditBalance: Math.max(0, Number(targetCredit.outstandingBalance || 0)),
            lastCreditUpdate: new Date()
          }
        },
        { session }
      );
    }

    const deleteRes = await Retailer.deleteOne({ _id: sourceId }).session(session);
    counters.sourceRetailerDeleted = deleteRes.deletedCount;

    await session.commitTransaction();
    return counters;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const printSummary = (sourceRetailer, targetRetailer, counts) => {
  console.log('\n📊 Merge Preview Summary');
  console.log('────────────────────────────────────────');
  console.log(`From: ${sourceRetailer.name} (${sourceRetailer._id})`);
  console.log(`To  : ${targetRetailer.name} (${targetRetailer._id})`);
  console.log('');
  console.log(`Sale: ${counts.sales}`);
  console.log(`ChequeManagement: ${counts.cheques}`);
  console.log(`CashManagement: ${counts.cashManagement}`);
  console.log(`CreditManagement: ${counts.creditMgmt}`);
  console.log(`CreditLedger: ${counts.creditLedger}`);
  console.log(`RetailerCreditLedger: ${counts.retailerCreditLedger}`);
  console.log(`CounterSale: ${counts.counterSales}`);
  console.log(`CounterSaleCustomer links: ${counts.counterCustomers}`);
  console.log(`DriverLoad manualProducts: ${counts.driverLoads}`);
  console.log('CashCollection nested arrays:');
  Object.entries(counts.cashCollectionArrays).forEach(([key, value]) => {
    console.log(`  - ${key}: ${value}`);
  });
  console.log('');
};

const main = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const sourceRetailer = await findRetailerByName(fromName);
    const targetRetailer = await findRetailerByName(toName);

    if (!sourceRetailer) {
      console.error(`❌ Source retailer not found: ${fromName}`);
      process.exit(1);
    }

    if (!targetRetailer) {
      console.error(`❌ Target retailer not found: ${toName}`);
      process.exit(1);
    }

    if (String(sourceRetailer._id) === String(targetRetailer._id)) {
      console.error('❌ Source and target resolved to same retailer document.');
      process.exit(1);
    }

    const counts = await getSummaryCounts(sourceRetailer._id);
    printSummary(sourceRetailer, targetRetailer, counts);

    if (!shouldExecute) {
      console.log('🧪 Dry run complete. No data changed.');
      console.log('➡️  Re-run with --execute to apply merge.');
      return;
    }

    console.log('🚀 Executing merge...');
    const result = await runMerge({ sourceRetailer, targetRetailer });

    console.log('✅ Merge completed successfully');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('❌ Merge failed:', error.message);
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
    console.log('🔌 MongoDB connection closed');
  }
};

main();
