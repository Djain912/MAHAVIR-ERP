import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const db = mongoose.connection.db;
  
  const itemCodes = ['KOC200', 'SPR200', 'TUP200', 'TUP300', 'SPR300'];
  
  console.log('Testing product lookup with regex:\n');
  
  // Simulate the same query as stockService
  const regexPattern = `^(${itemCodes.join('|')})/`;
  console.log('Regex pattern:', regexPattern);
  
  const products = await db.collection('products').find({
    $or: [
      { code: { $in: itemCodes } },
      { code: { $regex: regexPattern, $options: 'i' } }
    ]
  }).toArray();
  
  console.log('\nProducts found:', products.length);
  for (const p of products) {
    console.log(`  ${p.code} (qty: ${p.quantity})`);
  }
  
  // Create map
  const productMap = new Map();
  products.forEach(p => {
    productMap.set(p.code, p);
    // Also map by partial codes
    const parts = p.code?.split('/') || [];
    parts.forEach(part => {
      if (!productMap.has(part)) productMap.set(part, p);
    });
  });
  
  console.log('\nMap keys:', [...productMap.keys()]);
  
  // Test lookup
  console.log('\nLookup tests:');
  for (const code of itemCodes) {
    const found = productMap.get(code);
    console.log(`  ${code}: ${found ? found.code : 'NOT FOUND'}`);
  }
  
  mongoose.disconnect();
});
