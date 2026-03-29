import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CreditLedger from './src/models/CreditLedger.js';
import CashCollection from './src/models/CashCollection.js';

await mongoose.connect(process.env.MONGODB_URI);

const invoiceNumber = 'INV-260326-027';
console.log(`=== Checking Payment Status for ${invoiceNumber} ===\n`);

// 1. Check CreditLedger for recent payments
const creditEntries = await CreditLedger.find({
  invoiceNumber: invoiceNumber
}).sort({ createdAt: -1 });

console.log(`CreditLedger entries: ${creditEntries.length}`);
creditEntries.forEach((entry, i) => {
  console.log(`${i+1}. ${entry.transactionType} | ₹${entry.amount} | ${entry.paymentMode || 'N/A'} | ${entry.createdAt?.toLocaleString()}`);
  console.log(`   Remarks: ${entry.remarks || 'N/A'}`);
});

// 2. Check for manual cash collection entries
console.log(`\n\nSearching for manual cash collection entries...`);
const manualCashEntries = await CashCollection.find({
  isManualEntry: true,
  createdAt: { $gte: new Date(Date.now() - 24*60*60*1000) } // Last 24 hours
}).limit(5).select('collectionDate remarks totalCash createdAt');

console.log(`Recent manual cash entries: ${manualCashEntries.length}`);
manualCashEntries.forEach((entry, i) => {
  console.log(`${i+1}. ${entry.collectionDate?.toDateString()} | ₹${entry.totalCash} | ${entry.remarks}`);
});

// 3. Check if there's a reference to this invoice
const cashWithInvoice = await CashCollection.findOne({
  $or: [
    { 'manualCashEntries.invoiceNumber': invoiceNumber },
    { remarks: { $regex: invoiceNumber, $options: 'i' } }
  ]
});

console.log(`\n\nCashCollection with this invoice: ${cashWithInvoice ? 'YES' : 'NO'}`);

// 4. Get latest credit payment for this invoice
const latestPayment = creditEntries[0];
if (latestPayment) {
  console.log(`\n\nLatest Payment Details:`);
  console.log(`Type: ${latestPayment.transactionType}`);
  console.log(`Amount: ₹${latestPayment.amount}`);
  console.log(`Mode: ${latestPayment.paymentMode}`);
  console.log(`Created: ${latestPayment.createdAt?.toLocaleString()}`);
  console.log(`Retailer/Customer: ${latestPayment.customerId || latestPayment.retailerId}`);
}

await mongoose.connection.close();
