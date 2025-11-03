/**
 * Rename Duplicate Product Code
 * Renames MON350 (Monster Ultra) to MON350A
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './src/models/Product.js';

dotenv.config();

async function renameDuplicateProduct() {
  console.log('🔧 Renaming Duplicate Product Code\n');
  console.log('='.repeat(70));
  
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Database connected\n');
    
    // Find Monster Ultra (the second one)
    const monsterUltra = await Product.findById('69037556e507dc10400f6da0');
    
    if (!monsterUltra) {
      console.log('❌ Product not found');
      process.exit(1);
    }
    
    console.log('Found product to rename:');
    console.log(`  Name: ${monsterUltra.brandFullName}`);
    console.log(`  Current Code: ${monsterUltra.code}`);
    console.log('');
    
    // Rename to MON350A
    monsterUltra.code = 'MON350A';
    await monsterUltra.save();
    
    console.log('✅ Successfully renamed!');
    console.log(`  New Code: ${monsterUltra.code}`);
    console.log('');
    
    // Verify no more duplicates
    const allMON350 = await Product.find({ code: { $regex: /^MON350/i } });
    console.log('All Monster 350ML products:');
    allMON350.forEach(p => {
      console.log(`  - ${p.code}: ${p.brandFullName}`);
    });
    
    console.log('\n🎉 Duplicate fixed!');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
}

renameDuplicateProduct();
