import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
import CreditLedger from './src/models/CreditLedger.js';

await mongoose.connect(process.env.MONGODB_URI);

// Search for payment history entries related to CS-000317
const creditEntries = await CreditLedger.find({ 
  $or: [
    { referenceNumber: 'CS-000317' },
    { remarks: { $regex: 'CS-000317', $options: 'i' } }
  ]
});

console.log('CreditLedger entries for CS-000317:', creditEntries.length);
console.log('');
creditEntries.forEach((e, i) => {
  console.log(`${i+1}. Type: ${e.type}`);
  console.log(`   Amount: ₹${e.amount}`);
  console.log(`   Mode: ${e.mode}`);
  console.log(`   Remarks: ${e.remarks}`);
  console.log(`   ID: ${e._id}`);
  console.log('');
});

await mongoose.connection.close();
