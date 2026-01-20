import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const result = await mongoose.connection.db.collection('cashcollections').updateOne(
    { _id: new mongoose.Types.ObjectId('696f809ff82ce00ccc06acc4') }, 
    { $set: { billCancelStockProcessed: false } }
  );
  
  console.log('Reset billCancelStockProcessed to false');
  console.log('Modified:', result.modifiedCount);
  
  // Also reset the stock for the bill cancel items to original values
  // MZM1.2 (Maaza): was 1005.08 (with BC), should be 999.06 (without BC)
  // MMNM135 (Tetra Nimbu): was 1002.15 (with BC), should be 1000 (without BC)
  
  const db = mongoose.connection.db;
  
  // Reset Maaza stock
  const maaza = await db.collection('products').findOne({ code: 'MZM1.2' });
  if (maaza) {
    await db.collection('products').updateOne(
      { _id: maaza._id },
      { $set: { quantity: 999.06 } }
    );
    console.log('Reset MZM1.2 stock to 999.06');
  }
  
  // Reset Tetra Nimbu stock
  const tetra = await db.collection('products').findOne({ code: 'MMNM135' });
  if (tetra) {
    await db.collection('products').updateOne(
      { _id: tetra._id },
      { $set: { quantity: 1000 } }
    );
    console.log('Reset MMNM135 stock to 1000');
  }
  
  mongoose.disconnect();
});
