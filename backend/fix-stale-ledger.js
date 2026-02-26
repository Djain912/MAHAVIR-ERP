/**
 * One-time cleanup: remove CreditLedger entries for already-deleted CounterSale orders
 * and fix CreditManagement totals.
 *
 * Run: node fix-stale-ledger.js
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

// Minimal schemas
const CounterSaleOrder = mongoose.model('CounterSaleOrder', new mongoose.Schema({
  orderNumber: String, status: String, totalAmount: Number,
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'CounterSaleCustomer' },
  deletedAt: Date
}, { strict: false }));

const CounterSaleCustomer = mongoose.model('CounterSaleCustomer', new mongoose.Schema({
  originalCustomerId: mongoose.Schema.Types.ObjectId, customerType: String, name: String
}, { strict: false }));

const CreditLedger = mongoose.model('CreditLedger', new mongoose.Schema({
  invoiceNumber: String, customerId: mongoose.Schema.Types.ObjectId, description: String
}, { strict: false }));

const CreditManagement = mongoose.model('CreditManagement', new mongoose.Schema({
  partyId: mongoose.Schema.Types.ObjectId,
  totalCreditGiven: Number, totalPaymentReceived: Number, outstandingBalance: Number,
  transactions: [{ transactionType: String, amount: Number, orderReference: mongoose.Schema.Types.ObjectId }]
}, { strict: false }));

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected to MongoDB');

  // Find all deleted CounterSale orders
  const deletedOrders = await CounterSaleOrder.find({ status: 'Deleted' })
    .populate('customerId')
    .lean();

  console.log(`Found ${deletedOrders.length} deleted order(s)`);

  for (const order of deletedOrders) {
    const customer = order.customerId;
    const partyId = customer?.originalCustomerId || customer?._id;
    console.log(`\nProcessing: ${order.orderNumber} | ₹${order.totalAmount} | partyId: ${partyId}`);

    // Delete stale CreditLedger entries
    const del = await CreditLedger.deleteMany({
      $or: [
        { invoiceNumber: order.orderNumber },
        { customerId: partyId, description: { $regex: order.orderNumber, $options: 'i' } }
      ]
    });
    console.log(`  🗑️  CreditLedger: deleted ${del.deletedCount} entries`);

    // Fix CreditManagement
    if (partyId) {
      const cm = await CreditManagement.findOne({ partyId });
      if (cm) {
        // Remove the Credit Given transaction
        const before = cm.transactions.length;
        cm.transactions = cm.transactions.filter(t => {
          const refMatch = t.orderReference?.toString() === order._id.toString();
          const typeMatch = t.transactionType === 'Credit Given' || t.transactionType === 'Credit Adjustment';
          return !(refMatch && typeMatch);
        });
        const removed = before - cm.transactions.length;

        const prev = cm.totalCreditGiven;
        cm.totalCreditGiven = Math.max(0, cm.totalCreditGiven - order.totalAmount);
        cm.outstandingBalance = cm.totalCreditGiven - cm.totalPaymentReceived;
        await cm.save();
        console.log(`  ✅ CreditManagement: removed ${removed} tx, totalCreditGiven ${prev} → ${cm.totalCreditGiven}, outstanding → ${cm.outstandingBalance}`);
      } else {
        console.log(`  ℹ️  No CreditManagement record found for partyId ${partyId}`);
      }
    }
  }

  console.log('\n✅ Done');
  await mongoose.disconnect();
}

run().catch(e => { console.error(e); process.exit(1); });
