import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

// Search in bifurcationdrafts
const bifurcationDrafts = await db.collection('bifurcationdrafts').find({
  $or: [
    { 'transactions.referenceNumber': 'CS-000317' },
    { 'transactions.remarks': { $regex: 'CS-000317', $options: 'i' } }
  ]
}).toArray();

console.log('Bifurcation Drafts with CS-000317:', bifurcationDrafts.length);
bifurcationDrafts.forEach(doc => {
  console.log('\nDoc ID:', doc._id);
  if (doc.transactions) {
    doc.transactions.forEach((t, i) => {
      if (t.referenceNumber === 'CS-000317' || (t.remarks && t.remarks.includes('CS-000317'))) {
        console.log(`  Transaction ${i}: ${t.type} | ₹${t.amount} | ${t.mode} | ${t.remarks}`);
      }
    });
  }
});

// Also check creditledgers directly
const creditLedgers = await db.collection('creditledgers').find({
  $or: [
    { referenceNumber: 'CS-000317' },
    { remarks: { $regex: 'CS-000317', $options: 'i' } }
  ]
}).toArray();

console.log('\n\nCreditLedgers with CS-000317:', creditLedgers.length);
creditLedgers.forEach((doc, i) => {
  console.log(`${i+1}. Type: ${doc.type} | Amount: ₹${doc.amount} | Mode: ${doc.mode}`);
  console.log(`   Remarks: ${doc.remarks}`);
  console.log(`   ID: ${doc._id}`);
});

await mongoose.connection.close();
