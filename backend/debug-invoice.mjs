import mongoose from 'mongoose';
import CashCollection from './src/models/CashCollection.js';
import CreditLedger from './src/models/CreditLedger.js';

await mongoose.connect('mongodb+srv://shivansh:Shivansh123@mahavir-erp.jlthl.mongodb.net/mahavir-erp');

// Find invoice INV-080426-006
const ledgerEntries = await CreditLedger.find({
  invoiceNumber: 'INV-080426-006'
}).sort({ createdAt: -1 }).lean();

console.log('=== LEDGER ENTRIES FOR INV-080426-006 ===');
ledgerEntries.forEach(entry => {
  console.log(`\n${entry.transactionType} | ₹${entry.amount} | Mode: ${entry.paymentMode} | Date: ${entry.createdAt}`);
  console.log(`  Source: ${entry.source} | CollectionId: ${entry.collectionId}`);
  if (entry.chequeNumber) console.log(`  Cheque: ${entry.chequeNumber}`);
});

// Find the ₹13,592 payment entry (CREDIT_RECEIVED)
const creditReceivedEntry = ledgerEntries.find(e => e.transactionType === 'CREDIT_RECEIVED' && e.amount === -13592);
if (creditReceivedEntry) {
  console.log('\n\n=== ₹13,592 PAYMENT ENTRY DETAILS ===');
  console.log(`Collection ID: ${creditReceivedEntry.collectionId}`);
  
  // Find the CashCollection that created this entry
  const collection = await CashCollection.findById(creditReceivedEntry.collectionId)
    .select('collectionDate creditReceivedAllocations').lean();
  
  if (collection) {
    console.log(`Collection Date: ${collection.collectionDate}`);
    console.log(`\nCredit Received Allocations in this collection:`);
    (collection.creditReceivedAllocations || []).forEach((alloc, idx) => {
      const totalPayment = (alloc.cashAmount || 0) + (alloc.chequeAmount || 0);
      console.log(`\n  [${idx+1}] ${alloc.invoiceNumber} | Total: ₹${totalPayment}`);
      console.log(`      Cash: ₹${alloc.cashAmount || 0}, Cheque: ₹${alloc.chequeAmount || 0}`);
      if (alloc.chequeNumber) console.log(`      Cheque#: ${alloc.chequeNumber}`);
      console.log(`      Shop: ${alloc.shopName}`);
    });
  }
}

process.exit(0);
