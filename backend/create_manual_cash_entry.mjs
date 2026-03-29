import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import ManualCashEntry from './src/models/ManualCashEntry.js';

await mongoose.connect(process.env.MONGODB_URI);

const invoiceNumber = 'INV-260326-027';
const customerName = 'Kolte Xerox';
const amount = 500;
const collectionDate = new Date('2026-03-29');

console.log(`=== Creating Manual Cash Collection Entry ===\n`);
console.log(`Invoice: ${invoiceNumber}`);
console.log(`Customer: ${customerName}`);
console.log(`Amount: ₹${amount}`);
console.log(`Date: ${collectionDate.toDateString()}\n`);

// Create manual cash entry
const manualCashEntry = await ManualCashEntry.create({
  customerName: customerName,
  customerType: 'Retailer',
  date: collectionDate,
  billNumber: invoiceNumber,
  amount: amount,
  remarks: `Payment received from ${customerName} against invoice ${invoiceNumber}`,
  createdBy: 'Admin'
});

console.log('✅ Manual Cash Collection Entry Created');
console.log(`Entry ID: ${manualCashEntry._id}`);
console.log(`Customer: ${manualCashEntry.customerName}`);
console.log(`Amount: ₹${manualCashEntry.amount}`);
console.log(`Bill: ${manualCashEntry.billNumber}`);

// Verify it was created
const verify = await ManualCashEntry.findById(manualCashEntry._id);
if (verify) {
  console.log('\n✅ VERIFIED: Manual cash entry now exists in database');
  console.log(`  Date: ${verify.date.toDateString()}`);
  console.log(`  Amount: ₹${verify.amount}`);
  console.log(`  Remarks: ${verify.remarks}`);
}

await mongoose.connection.close();
