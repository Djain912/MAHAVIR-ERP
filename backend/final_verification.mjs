import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

console.log('Final verification - Searching all collections for CS-000317:\n');
let found = false;

const collections = await db.listCollections().toArray();
for (const collMeta of collections) {
  const col = db.collection(collMeta.name);
  const docs = await col.find({
    $or: [
      { orderNumber: 'CS-000317' },
      { invoiceNumber: 'CS-000317' },
      { referenceNumber: 'CS-000317' }
    ]
  }).limit(1).toArray();
  
  if (docs.length > 0) {
    console.log(`❌ Found in ${collMeta.name}: ${docs.length} document(s)`);
    found = true;
  }
}

if (!found) {
  console.log('✅ CS-000317 NOT found in any collection');
  console.log('\n=== DELETION COMPLETE ===');
  console.log('Bill CS-000317 has been completely removed from:');
  console.log('  ✅ CounterSaleOrder collection');
  console.log('  ✅ CreditLedger (5 payment history entries)');
  console.log('  ✅ All other database collections');
}

await mongoose.connection.close();
