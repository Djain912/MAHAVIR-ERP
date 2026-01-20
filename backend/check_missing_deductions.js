import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const db = mongoose.connection.db;
  
  const load = await db.collection('driverloads').findOne({ 
    _id: new mongoose.Types.ObjectId('696f7f74f82ce00ccc06a9cf') 
  });
  
  const missingCodes = ['KOC200', 'SPR200', 'TUP200', 'TUP300', 'SPR300'];
  
  console.log('Picklist items with missing product codes:');
  console.log('');
  
  for (const item of load.pickListItems) {
    if (missingCodes.includes(item.itemCode)) {
      console.log(`${item.itemCode}:`);
      console.log(`  sellQty: ${item.sellQty}`);
      console.log(`  shopName: ${item.shopName}`);
      
      // Find matching product with /xxxP suffix
      const product = await db.collection('products').findOne({ 
        code: { $regex: new RegExp('^' + item.itemCode + '/') } 
      });
      
      if (product) {
        console.log(`  Matching product: ${product.code}`);
        console.log(`  Current qty: ${product.quantity}`);
        console.log(`  Expected qty (if deducted): ${(1000 - item.sellQty).toFixed(2)}`);
        console.log(`  ❌ STOCK NOT DEDUCTED!`);
      }
      console.log('');
    }
  }
  
  mongoose.disconnect();
});
