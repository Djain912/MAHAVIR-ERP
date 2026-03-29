import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;

// List all collections
const collections = await db.listCollections().toArray();
console.log('All collections in database:');
collections.forEach(c => console.log('  -', c.name));

// Check if there's an invoices or counterSaleOrders collection
const counterSaleOrdersCollection = await db.collection('countersaleorders').findOne({ orderNumber: 'CS-000317' });
console.log('\n\nCS-000317 in countersaleorders:', counterSaleOrdersCollection ? 'YES' : 'NO');

// Try to find in any collection
console.log('\n\nSearching all collections for CS-000317:');
for (const collMeta of collections) {
  const col = db.collection(collMeta.name);
  const docs = await col.find({
    $or: [
      { orderNumber: 'CS-000317' },
      { invoiceNumber: 'CS-000317' },
      { referenceNumber: 'CS-000317' },
      { 'remarks': { $regex: 'CS-000317', $options: 'i' } }
    ]
  }).limit(1).toArray();
  
  if (docs.length > 0) {
    console.log(`Found in ${collMeta.name}: ${docs.length} document(s)`);
  }
}

await mongoose.connection.close();
