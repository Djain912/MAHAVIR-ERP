/**
 * Fix Duplicate Product Code
 * Investigates and fixes MON350 duplicate
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './src/models/Product.js';

dotenv.config();

async function fixDuplicateProduct() {
  console.log('🔍 Investigating Duplicate Product Code: MON350\n');
  console.log('='.repeat(70));
  
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Database connected\n');
    
    // Find all products with MON350
    const duplicates = await Product.find({ code: 'MON350' });
    
    console.log(`Found ${duplicates.length} products with code MON350:\n`);
    
    duplicates.forEach((p, index) => {
      console.log(`Product ${index + 1}:`);
      console.log(`  ID: ${p._id}`);
      console.log(`  Name: ${p.brandFullName}`);
      console.log(`  Brand: ${p.brand}`);
      console.log(`  ML: ${p.ml}`);
      console.log(`  Type: ${p.type}`);
      console.log(`  MRP: ${p.mrp}`);
      console.log(`  Purchase Rate: ${p.purchaseRate}`);
      console.log(`  Created: ${p.createdAt}`);
      console.log(`  Active: ${p.active}`);
      console.log('');
    });
    
    // Check if they're actually the same product
    if (duplicates.length === 2) {
      const p1 = duplicates[0];
      const p2 = duplicates[1];
      
      const isSame = 
        p1.brandFullName === p2.brandFullName &&
        p1.ml === p2.ml &&
        p1.brand === p2.brand;
      
      if (isSame) {
        console.log('⚠️  These appear to be duplicate entries of the same product.');
        console.log('\nRecommendation: Delete the newer entry');
        console.log(`Keep: ${p1._id} (created ${p1.createdAt})`);
        console.log(`Delete: ${p2._id} (created ${p2.createdAt})`);
        
        // Check if either is used in stock
        const { default: StockIn } = await import('./src/models/StockIn.js');
        const p1InStock = await StockIn.findOne({ productId: p1._id });
        const p2InStock = await StockIn.findOne({ productId: p2._id });
        
        console.log('\nStock Usage:');
        console.log(`Product 1 in stock: ${p1InStock ? 'YES' : 'NO'}`);
        console.log(`Product 2 in stock: ${p2InStock ? 'YES' : 'NO'}`);
        
        if (!p2InStock && p1InStock) {
          console.log('\n✅ Safe to delete Product 2 (not used in any stock)');
          console.log('\nTo delete, run:');
          console.log(`db.products.deleteOne({ _id: ObjectId("${p2._id}") })`);
        } else if (p2InStock && !p1InStock) {
          console.log('\n⚠️  Product 2 is in stock but Product 1 is not');
          console.log('Recommendation: Delete Product 1 instead');
        } else if (p2InStock && p1InStock) {
          console.log('\n⚠️  Both products are used in stock!');
          console.log('Recommendation: Merge stock records or rename one product');
        }
      } else {
        console.log('ℹ️  These are different products with same code.');
        console.log('Recommendation: Rename one to MON350-A or MON350-B');
        
        console.log('\nSuggested Changes:');
        console.log(`1. Keep ${p1._id} as MON350`);
        console.log(`2. Rename ${p2._id} to MON350-A`);
      }
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
}

fixDuplicateProduct();
