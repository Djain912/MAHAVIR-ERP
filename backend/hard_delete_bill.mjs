import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CounterSaleOrder from './src/models/CounterSaleOrder.js';

await mongoose.connect(process.env.MONGODB_URI);

console.log('=== HARD DELETE: CS-000317 ===\n');

// Get bill info before delete
const bill = await CounterSaleOrder.findOne({ orderNumber: 'CS-000317' });
if (!bill) {
  console.log('❌ Bill not found');
  await mongoose.connection.close();
  process.exit(1);
}

console.log('Bill to delete:');
console.log(`  Order: ${bill.orderNumber}`);
console.log(`  Customer: ${bill.customerId?.name || 'Unknown'}`);
console.log(`  Amount: ₹${bill.totalBilledAmount}`);
console.log(`  Status: ${bill.status}`);
console.log(`  Payment: ${bill.paymentStatus}`);
console.log(`  Date: ${bill.orderDate ? new Date(bill.orderDate).toLocaleDateString() : 'N/A'}`);
console.log(`  ID: ${bill._id}\n`);

// Hard delete
const result = await CounterSaleOrder.deleteOne({ orderNumber: 'CS-000317' });

console.log('Deletion Result:');
console.log(`  Deleted: ${result.deletedCount} document(s)`);

// Verify deletion
const verify = await CounterSaleOrder.findOne({ orderNumber: 'CS-000317' });
if (verify) {
  console.log('\n❌ ERROR: Bill still exists after deletion!');
} else {
  console.log('✅ CONFIRMED: Bill completely removed from database');
}

await mongoose.connection.close();
