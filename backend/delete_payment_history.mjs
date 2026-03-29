import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CreditLedger from './src/models/CreditLedger.js';

await mongoose.connect(process.env.MONGODB_URI);

console.log('=== Finding CS-000317 CreditLedger Entry ===\n');

// Find all entries related to CS-000317
const entries = await CreditLedger.find({
  $or: [
    { invoiceNumber: 'CS-000317' },
    { referenceNumber: 'CS-000317' },
    { remarks: { $regex: 'CS-000317', $options: 'i' } }
  ]
}).sort({ createdAt: -1 });

console.log(`Found ${entries.length} CreditLedger entry(ies):\n`);
entries.forEach((entry, i) => {
  console.log(`${i+1}. ID: ${entry._id}`);
  console.log(`   Type: ${entry.transactionType || entry.type}`);
  console.log(`   Amount: ₹${entry.amount}`);
  console.log(`   Mode: ${entry.paymentMode || entry.mode}`);
  console.log(`   Invoice: ${entry.invoiceNumber}`);
  console.log(`   Remarks: ${entry.remarks}`);
  console.log(`   Created: ${entry.createdAt?.toDateString()}`);
  console.log('');
});

console.log('=== DELETING ENTRIES ===\n');

// Delete all related entries
const deleteResult = await CreditLedger.deleteMany({
  $or: [
    { invoiceNumber: 'CS-000317' },
    { referenceNumber: 'CS-000317' },
    { remarks: { $regex: 'CS-000317', $options: 'i' } }
  ]
});

console.log(`Deleted: ${deleteResult.deletedCount} CreditLedger entry(ies)`);

// Verify
const verify = await CreditLedger.find({
  $or: [
    { invoiceNumber: 'CS-000317' },
    { referenceNumber: 'CS-000317' },
    { remarks: { $regex: 'CS-000317', $options: 'i' } }
  ]
});

console.log(`\n✅ Verification: ${verify.length} entries remaining (should be 0)`);

await mongoose.connection.close();
