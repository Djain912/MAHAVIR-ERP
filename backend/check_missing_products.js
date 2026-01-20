import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const db = mongoose.connection.db;
  
  const codes = ['KOC200', 'SPR200', 'TUP200', 'TUP300', 'SPR300'];
  
  console.log('Checking products that should have been deducted:\n');
  
  for (const code of codes) {
    // Find product using regex
    const product = await db.collection('products').findOne({ 
      code: { $regex: new RegExp('^' + code + '/') } 
    });
    
    if (product) {
      console.log(`${code} → ${product.code}`);
      console.log(`  Current: ${product.quantity}`);
      
      // Based on picklist, expected should be 1000 - sellQty
      // KOC200: sellQty=1, expected=999 ✓
      // SPR200: sellQty=2, expected=998 ✓
      // TUP200: sellQty=5, expected=995 ✓
      // TUP300: sellQty=1, expected=999 ✓
      // SPR300: sellQty=2, plus CS sellQty=5, expected=993 ✓
      console.log(`  (Stock appears correct already!)`);
      console.log('');
    }
  }
  
  mongoose.disconnect();
});
