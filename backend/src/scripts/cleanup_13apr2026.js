/**
 * Cleanup Script — 13 Apr 2026
 * ============================
 * Tasks:
 *   1. Delete "PRASHANT ONLINE" credit-payment cash collection entry
 *      and its CreditLedger CREDIT_RECEIVED for INV-110426-034,
 *      then reverse the CreditManagement payment totals for that customer.
 *   2. Delete "vipul owner" ManualCashEntry.
 *   3. INV-110426-034 will be marked unpaid automatically once its
 *      CREDIT_RECEIVED ledger entry is deleted and balance recalculated.
 *
 * Usage:
 *   node src/scripts/cleanup_13apr2026.js          ← dry run (safe)
 *   node src/scripts/cleanup_13apr2026.js --apply  ← actually delete
 */

import mongoose from 'mongoose';
import dns from 'node:dns';
import dotenv from 'dotenv';
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';
const APPLY = process.argv.includes('--apply');

// Fix DNS for MongoDB SRV (same as database.js)
if (MONGODB_URI.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

// ─── Inline schemas (minimal, enough for queries) ────────────────────────────

const creditLedgerSchema = new mongoose.Schema(
  {
    customerId:      { type: mongoose.Schema.Types.ObjectId },
    customerName:    { type: String },
    customerType:    { type: String },
    transactionType: { type: String },
    amount:          { type: Number },
    invoiceNumber:   { type: String },
    paymentMode:     { type: String },
    source:          { type: String },
    collectionId:    { type: String },
    runningBalance:  { type: Number, default: 0 },
    previousBalance: { type: Number, default: 0 },
    description:     { type: String },
    transactionDate: { type: Date, default: null },
  },
  { timestamps: true, strict: false }
);
creditLedgerSchema.statics.getCurrentBalance = async function (customerId) {
  const last = await this.findOne({ customerId }, { runningBalance: 1 }).sort({ createdAt: -1 }).lean();
  return last ? last.runningBalance : 0;
};
const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);

const cashCollectionSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const CashCollection = mongoose.model('CashCollection', cashCollectionSchema);

const manualCashEntrySchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const ManualCashEntry = mongoose.model('ManualCashEntry', manualCashEntrySchema);

const creditMgmtSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const CreditManagement = mongoose.model('CreditManagement', creditMgmtSchema);

const retailerSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const Retailer = mongoose.model('Retailer', retailerSchema);

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n) => '₹' + Math.abs(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

async function recalcRunningBalances(customerId, afterDate) {
  const subsequent = await CreditLedger.find({
    customerId,
    createdAt: { $gt: afterDate }
  }).sort({ createdAt: 1 });

  if (!subsequent.length) {
    // No subsequent entries — get the last entry before deleted ones
    const prev = await CreditLedger.findOne({ customerId, createdAt: { $lte: afterDate } })
      .sort({ createdAt: -1 });
    const balance = prev ? prev.runningBalance : 0;
    console.log(`   ↩️  No subsequent entries. Current balance: ${fmt(balance)}`);
    return balance;
  }

  // The balance to start from is stored in previousBalance of the first subsequent entry
  // (it was set when our deleted entries were present — we need to roll back)
  // Actually: we just re-read from DB fresh after deletion and let the chain recalculate.
  // The first subsequent entry's previousBalance already points to where we left off.
  // We need to get the NEW previous balance = last entry BEFORE afterDate that we kept.
  const prevKept = await CreditLedger.findOne({
    customerId,
    createdAt: { $lte: afterDate }
  }).sort({ createdAt: -1 });
  let runBal = prevKept ? prevKept.runningBalance : 0;

  for (const e of subsequent) {
    e.previousBalance = runBal;
    e.runningBalance = runBal + e.amount;
    runBal = e.runningBalance;
    if (APPLY) await e.save();
  }

  const finalBal = subsequent[subsequent.length - 1].runningBalance;
  console.log(`   ↩️  Recalculated ${subsequent.length} subsequent entries. New final balance: ${fmt(finalBal)}`);
  return finalBal;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB');
  console.log(APPLY ? '🔧 APPLY MODE — changes WILL be made' : '🔍 DRY RUN — no changes will be made');
  console.log('═'.repeat(72));

  // ══════════════════════════════════════════════════════════════════════════
  // TASK 1 — Delete PRASHANT ONLINE credit payment + reverse INV-110426-034
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n📋 TASK 1: Delete PRASHANT ONLINE credit payment for INV-110426-034');
  console.log('─'.repeat(72));

  // Find the CREDIT_RECEIVED ledger entry for INV-110426-034
  const creditReceivedEntries = await CreditLedger.find({
    invoiceNumber: 'INV-110426-034',
    transactionType: 'CREDIT_RECEIVED'
  }).lean();

  if (!creditReceivedEntries.length) {
    console.log('⚠️  No CREDIT_RECEIVED entries found for INV-110426-034');
  } else {
    for (const entry of creditReceivedEntries) {
      console.log(`   Found CREDIT_RECEIVED: _id=${entry._id}, customer=${entry.customerName}, amount=${fmt(entry.amount)}, collectionId=${entry.collectionId}`);
      console.log(`   paymentMode=${entry.paymentMode}, source=${entry.source}, createdAt=${entry.createdAt}`);
    }
  }

  // Find the CREDIT_GIVEN entry to identify customer
  const creditGivenEntry = await CreditLedger.findOne({
    invoiceNumber: 'INV-110426-034',
    transactionType: 'CREDIT_GIVEN'
  }).lean();

  if (creditGivenEntry) {
    console.log(`   Found CREDIT_GIVEN: customer=${creditGivenEntry.customerName} (${creditGivenEntry.customerId}), amount=${fmt(creditGivenEntry.amount)}`);
  } else {
    console.log('⚠️  No CREDIT_GIVEN entry found for INV-110426-034 — cannot identify customer');
  }

  // Find CreditPayment CashCollection (isCreditPaymentCollection=true) with this invoice
  const creditPaymentCollections = await CashCollection.find({
    isCreditPaymentCollection: true,
    'creditPayments.invoiceNumber': { $regex: 'INV-110426-034', $options: 'i' }
  }).lean();

  console.log(`\n   CashCollections with isCreditPaymentCollection=true matching invoice:`);
  if (!creditPaymentCollections.length) {
    console.log('   None found — will also check by collectionId from ledger entries');
  }
  for (const col of creditPaymentCollections) {
    console.log(`   CashCollection _id=${col._id}, creditPayments count=${col.creditPayments?.length}`);
    for (const cp of (col.creditPayments || [])) {
      console.log(`     payment: customerName=${cp.customerName}, invoiceNumber=${cp.invoiceNumber}, amount=${fmt(cp.amount)}`);
    }
  }

  // Also look up by collectionId from ledger
  const collectionIdsFromLedger = [...new Set(creditReceivedEntries.map(e => e.collectionId).filter(Boolean))];
  const collectionsFromLedger = [];
  for (const cid of collectionIdsFromLedger) {
    let col = null;
    try { col = await CashCollection.findById(cid).lean(); } catch {}
    if (!col) col = await CashCollection.findOne({ _id: cid }).lean();
    if (col) collectionsFromLedger.push(col);
    else console.log(`   CashCollection ${cid} (from ledger collectionId) not found in DB`);
  }
  if (collectionsFromLedger.length) {
    console.log(`\n   CashCollections found via ledger collectionId:`);
    for (const col of collectionsFromLedger) {
      console.log(`   _id=${col._id}, isCreditPaymentCollection=${col.isCreditPaymentCollection}`);
    }
  }

  if (APPLY) {
    // Delete CREDIT_RECEIVED ledger entries
    for (const entry of creditReceivedEntries) {
      console.log(`\n🗑️  Deleting CreditLedger CREDIT_RECEIVED _id=${entry._id}...`);
      await CreditLedger.deleteOne({ _id: entry._id });
      console.log('   ✅ Deleted');

      // Recalculate running balances
      if (entry.customerId) {
        const finalBal = await recalcRunningBalances(entry.customerId, entry.createdAt);
        // Update customer totalCreditBalance
        await Retailer.findByIdAndUpdate(entry.customerId, { totalCreditBalance: finalBal, lastCreditUpdate: new Date() })
          .catch(() => {}); // ignore if wholesaler or not found
      }
    }

    // Also delete ADVANCE_APPLIED entries for this collectionId (if any)
    for (const cid of collectionIdsFromLedger) {
      const advanceEntries = await CreditLedger.find({ collectionId: cid, transactionType: 'ADVANCE_APPLIED' });
      for (const ae of advanceEntries) {
        console.log(`🗑️  Deleting ADVANCE_APPLIED entry _id=${ae._id}...`);
        await CreditLedger.deleteOne({ _id: ae._id });
        console.log('   ✅ Deleted');
      }
    }

    // Reverse CreditManagement totalPaymentReceived
    const customerId = creditGivenEntry?.customerId || creditReceivedEntries[0]?.customerId;
    if (customerId) {
      // Use CREDIT_RECEIVED amount if available, otherwise use CREDIT_GIVEN amount (4600)
      const paymentAmount = creditReceivedEntries.filter(e => e.invoiceNumber).reduce((s, e) => s + Math.abs(e.amount), 0)
        || (creditGivenEntry ? Math.abs(creditGivenEntry.amount) : 0);
      const cm = await CreditManagement.findOne({ partyId: customerId });
      if (cm) {
        const oldReceived = cm.totalPaymentReceived || 0;
        const newReceived = Math.max(0, oldReceived - paymentAmount);
        const outstanding = (cm.totalCreditGiven || 0) - newReceived;
        await CreditManagement.updateOne({ _id: cm._id }, {
          $set: {
            totalPaymentReceived: newReceived,
            outstandingBalance: outstanding,
            creditStatus: outstanding > 0 ? 'Active' : (outstanding === 0 ? 'Cleared' : 'Advance')
          }
        });
        console.log(`✅ Reversed CreditManagement for ${cm.partyName}: totalPaymentReceived ${fmt(oldReceived)} → ${fmt(newReceived)}, outstanding now ${fmt(outstanding)}`);
      } else {
        console.log(`⚠️  No CreditManagement record found for customerId=${customerId}`);
      }
    }

    // Remove creditPayment entries from CashCollections
    const allCollsToClean = [...creditPaymentCollections, ...collectionsFromLedger];
    const dedupedColls = [...new Map(allCollsToClean.map(c => [String(c._id), c])).values()];
    for (const col of dedupedColls) {
      const before = (col.creditPayments || []).length;
      const updated = (col.creditPayments || []).filter(cp => cp.invoiceNumber !== 'INV-110426-034');
      if (updated.length < before) {
        await CashCollection.updateOne({ _id: col._id }, { $set: { creditPayments: updated } });
        console.log(`✅ Removed creditPayment entry from CashCollection ${col._id} (${before} → ${updated.length})`);
        // If no more credit payments, optionally delete the whole collection
        if (updated.length === 0) {
          await CashCollection.deleteOne({ _id: col._id });
          console.log(`🗑️  CashCollection ${col._id} now empty — deleted`);
        }
      }
    }
  } else {
    console.log('\n[DRY RUN] Would delete CREDIT_RECEIVED entries, reverse CreditManagement totals, and clean creditPayments from CashCollections.');
  }

  // ══════════════════════════════════════════════════════════════════════════
  // TASK 2 — Delete "vipul owner" ManualCashEntry (₹4,990 on 13 Apr 2026)
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n\n📋 TASK 2: Delete "vipul owner" ManualCashEntry');
  console.log('─'.repeat(72));

  const vipulEntries = await ManualCashEntry.find({
    customerName: { $regex: '^vipul owner$', $options: 'i' },
    amount: 4990
  }).lean();

  if (!vipulEntries.length) {
    console.log('⚠️  No ManualCashEntry found matching "vipul"');
  } else {
    for (const e of vipulEntries) {
      console.log(`   Found: _id=${e._id}, customerName=${e.customerName}, amount=${fmt(e.amount)}, date=${e.date}, denominations=${JSON.stringify(e.denominations)}`);
    }
  }

  if (APPLY) {
    for (const e of vipulEntries) {
      await ManualCashEntry.deleteOne({ _id: e._id });
      console.log(`🗑️  Deleted ManualCashEntry _id=${e._id} (${e.customerName}, ${fmt(e.amount)})`);
    }
  } else {
    console.log('\n[DRY RUN] Would delete the above ManualCashEntry documents.');
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SUMMARY
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(72));
  if (APPLY) {
    console.log('✅ Cleanup complete. Reload the admin dashboard to see changes.');
  } else {
    console.log('🔍 Dry run complete. Run with --apply to execute the changes.');
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
