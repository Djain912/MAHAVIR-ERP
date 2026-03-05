import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CreditLedger = db.collection('creditledgers');

// Find all entries where invoiceNumber is shared across multiple customers
// Group by invoiceNumber, then check if multiple customerIds exist
const duplicates = await CreditLedger.aggregate([
  { $match: { transactionType: 'CREDIT_GIVEN', source: 'COLLECTION_BIFURCATION' } },
  { $group: { 
    _id: '$invoiceNumber', 
    count: { $sum: 1 },
    uniqueCustomers: { $addToSet: '$customerId' },
    entries: { $push: { _id: '$_id', customerName: '$customerName', amount: '$amount', customerId: '$customerId' } }
  }},
  { $match: { count: { $gt: 1 } } },
  { $sort: { count: -1 } }
]).toArray();

console.log('=== MERGED INVOICE NUMBERS (same invoiceNumber, multiple entries) ===');
let totalToFix = 0;
for (const d of duplicates) {
  const uniqueCustomerCount = d.uniqueCustomers.length;
  console.log(`\nInvoice: "${d._id}" — ${d.count} entries, ${uniqueCustomerCount} unique customers`);
  for (const e of d.entries) {
    console.log(`  ${e.customerName} — ₹${Math.abs(e.amount)} (id: ${e._id})`);
  }
  if (d.count > 1) totalToFix += d.count;
}

if (duplicates.length === 0) {
  console.log('No merged invoice numbers found.');
} else {
  console.log(`\n=== TOTAL: ${duplicates.length} shared invoice numbers, ${totalToFix} entries to fix ===`);
}

await mongoose.disconnect();
