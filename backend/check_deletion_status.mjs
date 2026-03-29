import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CounterSaleOrder from './src/models/CounterSaleOrder.js';
import CreditLedger from './src/models/CreditLedger.js';
import CashCollection from './src/models/CashCollection.js';

await mongoose.connect(process.env.MONGODB_URI);

console.log('=== CS-000317 Deletion Status ===\n');

// Check CounterSaleOrder
const cso = await CounterSaleOrder.findOne({ orderNumber: 'CS-000317' });
if (cso) {
  console.log('✓ CounterSaleOrder found:');
  console.log(`  ID: ${cso._id}`);
  console.log(`  Status: ${cso.status}`);
  console.log(`  PaymentStatus: ${cso.paymentStatus}`);
  console.log(`  Amount: ₹${cso.totalBilledAmount}`);
} else {
  console.log('✗ CounterSaleOrder not found (already deleted?)');
}

// Check CreditLedger
const creditEntries = await CreditLedger.find({ referenceNumber: 'CS-000317' });
console.log(`\n✓ CreditLedger entries: ${creditEntries.length}`);
if (creditEntries.length > 0) {
  creditEntries.forEach((e, i) => {
    console.log(`  ${i+1}. Type: ${e.type}, Amount: ₹${e.amount}, Status: ${e.status}`);
  });
}

// Check CashCollection
const cashColls = await CashCollection.find({ counterSaleOrderIds: { $exists: true } }).limit(5);
const withBill = await CashCollection.findOne({ 'counterSalesWithCredit._id': cso?._id });
if (withBill) {
  console.log(`\n✓ CashCollection references found`);
} else {
  console.log(`\n✗ No CashCollection references found`);
}

await mongoose.connection.close();
console.log('\nNote: Previous deletion marked status as "Deleted" (soft delete)');
