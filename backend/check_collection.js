import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const db = mongoose.connection.db;
  
  const collection = await db.collection('cashcollections').findOne({ 
    _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') 
  });
  
  console.log('=== CASH COLLECTION DETAILS ===\n');
  console.log('Collection ID:', collection._id);
  console.log('Status:', collection.status);
  
  console.log('\n--- Picklist Collection ---');
  console.log('creditAllocations:', JSON.stringify(collection.picklistCollection?.creditAllocations, null, 2));
  console.log('billCancelItems:', JSON.stringify(collection.picklistCollection?.billCancelItems, null, 2));
  
  console.log('\n--- Counter Sales Collection ---');
  console.log('creditAllocations:', JSON.stringify(collection.counterSalesCollection?.creditAllocations, null, 2));
  console.log('billCancelItems:', JSON.stringify(collection.counterSalesCollection?.billCancelItems, null, 2));
  
  console.log('\n--- Flags ---');
  console.log('billCancelStockProcessed:', collection.billCancelStockProcessed);
  console.log('creditProcessed:', collection.creditProcessed);
  
  mongoose.disconnect();
});
