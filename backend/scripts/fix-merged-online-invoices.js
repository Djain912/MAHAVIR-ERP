/**
 * Fix merged "Online" invoice entries in CreditLedger.
 * Each entry gets a unique invoiceNumber so they appear as separate invoices.
 * Format: "Online-{CustomerName}-{index}" to keep them readable.
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const CreditLedger = db.collection('creditledgers');

// Find all CREDIT_GIVEN entries with invoiceNumber "Online" from COLLECTION_BIFURCATION
const mergedEntries = await CreditLedger.find({
  invoiceNumber: 'Online',
  transactionType: 'CREDIT_GIVEN',
  source: 'COLLECTION_BIFURCATION'
}).sort({ createdAt: 1 }).toArray();

console.log(`Found ${mergedEntries.length} merged "Online" CREDIT_GIVEN entries`);

if (mergedEntries.length === 0) {
  console.log('Nothing to fix.');
  await mongoose.disconnect();
  process.exit(0);
}

// Also find any CREDIT_RECEIVED entries that reference "Online" for the same customers
const customerIds = [...new Set(mergedEntries.map(e => e.customerId.toString()))];
const receivedEntries = await CreditLedger.find({
  invoiceNumber: 'Online',
  transactionType: { $in: ['CREDIT_RECEIVED', 'CHEQUE_BOUNCE', 'BILL_CANCELLED'] },
  customerId: { $in: mergedEntries.map(e => e.customerId) }
}).toArray();

console.log(`Found ${receivedEntries.length} "Online" CREDIT_RECEIVED/related entries`);

// Assign unique invoice numbers: "Online-{paddedIndex}"
// Group entries by customerId so each customer's credit_given + credit_received stay linked
let fixedCount = 0;
const customerInvoiceMap = new Map(); // customerId -> new invoiceNumber

for (let i = 0; i < mergedEntries.length; i++) {
  const entry = mergedEntries[i];
  const idx = String(i + 1).padStart(3, '0');
  const newInvoiceNum = `Online-${idx}`;
  
  // Store mapping for this customer
  const custId = entry.customerId.toString();
  if (!customerInvoiceMap.has(custId)) {
    customerInvoiceMap.set(custId, []);
  }
  customerInvoiceMap.get(custId).push({ oldId: entry._id, newInvoice: newInvoiceNum });
  
  // Update the CREDIT_GIVEN entry
  await CreditLedger.updateOne(
    { _id: entry._id },
    { $set: { invoiceNumber: newInvoiceNum } }
  );
  console.log(`  ✅ ${entry.customerName} — ₹${Math.abs(entry.amount)} → ${newInvoiceNum}`);
  fixedCount++;
}

// Now update any CREDIT_RECEIVED entries to match their customer's new invoice number
let receivedFixed = 0;
for (const received of receivedEntries) {
  const custId = received.customerId.toString();
  const mappings = customerInvoiceMap.get(custId);
  if (mappings && mappings.length > 0) {
    // Use the FIRST invoice number for this customer (most common case: 1 credit_given per customer)
    const newInvoice = mappings[0].newInvoice;
    await CreditLedger.updateOne(
      { _id: received._id },
      { $set: { invoiceNumber: newInvoice } }
    );
    console.log(`  🔗 Linked RECEIVED ${received.customerName} — ₹${Math.abs(received.amount)} → ${newInvoice}`);
    receivedFixed++;
  }
}

console.log(`\n=== DONE ===`);
console.log(`Fixed ${fixedCount} CREDIT_GIVEN entries with unique invoice numbers`);
console.log(`Fixed ${receivedFixed} CREDIT_RECEIVED entries to match`);

// Verify: no more entries with "Online" invoice
const remaining = await CreditLedger.countDocuments({ invoiceNumber: 'Online' });
console.log(`Remaining entries with invoiceNumber "Online": ${remaining}`);

await mongoose.disconnect();
