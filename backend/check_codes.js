import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const db = mongoose.connection.db;
  const codes = ['KOC200', 'SPR200', 'TUP200', 'TUP300', 'SPR300'];
  
  console.log('Checking for products matching missing codes:\n');
  
  for (const code of codes) {
    const products = await db.collection('products').find({ 
      code: { $regex: code } 
    }).toArray();
    
    console.log(`${code}:`);
    if (products.length > 0) {
      for (const p of products) {
        console.log(`  → ${p.code} (qty: ${p.quantity})`);
      }
    } else {
      console.log('  → NOT FOUND');
    }
  }
  
  mongoose.disconnect();
});
