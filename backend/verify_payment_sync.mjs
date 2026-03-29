import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CreditLedger from './src/models/CreditLedger.js';
import ManualCashEntry from './src/models/ManualCashEntry.js';

await mongoose.connect(process.env.MONGODB_URI);

const invoiceNumber = 'INV-260326-027';
console.log(`=== Complete Payment Record for ${invoiceNumber} ===\n`);

// Check CreditLedger
const creditEntries = await CreditLedger.find({
  invoiceNumber: invoiceNumber
}).sort({ createdAt: -1 });

console.log('1️⃣ CREDIT MANAGEMENT (CreditLedger):');
console.log(`   Entries: ${creditEntries.length}`);
creditEntries.forEach((entry, i) => {
  console.log(`   ${i+1}. ${entry.transactionType} | ₹${Math.abs(entry.amount)} | ${entry.paymentMode} | ${entry.createdAt?.toLocaleString()}`);
});

// Check ManualCashEntry
const manualCashEntries = await ManualCashEntry.find({
  billNumber: invoiceNumber
});

console.log(`\n2️⃣ CASH COLLECTION (ManualCashEntry):`);
console.log(`   Entries: ${manualCashEntries.length}`);
manualCashEntries.forEach((entry, i) => {
  console.log(`   ${i+1}. ₹${entry.amount} | ${entry.date?.toDateString()} | ${entry.customerName}`);
  console.log(`      Remarks: ${entry.remarks}`);
});

if (creditEntries.length > 0 && manualCashEntries.length > 0) {
  console.log(`\n✅ SYNCED: Payment is now showing in both Credit Management AND Cash Collection`);
} else {
  console.log(`\n❌ INCOMPLETE: Payment not fully synced`);
}

await mongoose.connection.close();
