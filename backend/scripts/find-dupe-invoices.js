/**
 * Find all duplicate synthetic invoice numbers in the imported data
 */
import mongoose from 'mongoose';
import CreditLedger from '../src/models/CreditLedger.js';

async function findDuplicates() {
  await mongoose.connect('mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp');
  
  // Find all invoice numbers that appear more than once with CREDIT_GIVEN
  const dupes = await CreditLedger.aggregate([
    { $match: { transactionType: 'CREDIT_GIVEN' } },
    { $group: {
      _id: '$invoiceNumber',
      count: { $sum: 1 },
      entries: { $push: {
        id: '$_id',
        customerName: '$customerName',
        amount: '$amount',
        date: '$createdAt',
        driverName: '$driverName',
        customerType: '$customerType'
      }}
    }},
    { $match: { count: { $gt: 1 } } },
    { $sort: { count: -1 } }
  ]);
  
  console.log(`Found ${dupes.length} invoice numbers with duplicate CREDIT_GIVEN entries:\n`);
  
  let totalAffected = 0;
  for (const dupe of dupes) {
    const totalAmount = dupe.entries.reduce((s, e) => s + Math.abs(e.amount), 0);
    console.log(`Invoice: ${dupe._id} (${dupe.count} entries, total ₹${totalAmount})`);
    for (const e of dupe.entries) {
      const dateStr = new Date(e.date).toISOString().slice(0, 10);
      console.log(`  → ${dateStr} | ${e.customerName} | ₹${Math.abs(e.amount)} | ${e.driverName || '-'} | ${e.customerType}`);
    }
    totalAffected += dupe.count;
    console.log('');
  }
  
  // Also check IMPORT-prefixed specifically
  const importDupes = dupes.filter(d => d._id.startsWith('IMPORT'));
  console.log(`\nIMPORT-prefixed duplicates: ${importDupes.length}`);
  console.log(`Total CREDIT_GIVEN entries affected: ${totalAffected}`);
  
  // Also check: are there real invoice numbers that are duplicated?
  const realDupes = dupes.filter(d => !d._id.startsWith('IMPORT'));
  if (realDupes.length > 0) {
    console.log(`\n⚠️ Real invoice numbers with duplicates: ${realDupes.length}`);
    for (const d of realDupes) {
      console.log(`  ${d._id}: ${d.count} entries`);
    }
  }
  
  await mongoose.disconnect();
}

findDuplicates().catch(e => { console.error(e); process.exit(1); });
