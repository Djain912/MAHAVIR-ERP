/**
 * Fix Crate Floor Stock Error
 * 
 * Issue: Crate bill cancel (-3 qty) incorrectly increased floor stock from 104629.0 to 104639.0
 * This happened because the regex /crate/i didn't match "CRT" product code.
 * 
 * Solution: Restore crate stock to previous value (104629.0)
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

// Product schema (minimal for this fix)
const productSchema = new mongoose.Schema({
  productName: String,
  productCode: String,
  quantity: Number
}, { strict: false });

const Product = mongoose.model('Product', productSchema);

async function fixCrateStock() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    // Find the Crate product (could be "CRT" or "Crate")
    const crateProduct = await Product.findOne({
      $or: [
        { productCode: { $regex: /^crt$/i } },
        { productCode: { $regex: /crate/i } },
        { productName: { $regex: /^crt$/i } },
        { productName: { $regex: /crate/i } }
      ]
    });

    if (!crateProduct) {
      console.log('❌ Crate product not found');
      process.exit(1);
    }

    console.log(`\n📦 Found Crate Product:`);
    console.log(`   ID: ${crateProduct._id}`);
    console.log(`   Name: ${crateProduct.productName}`);
    console.log(`   Code: ${crateProduct.productCode}`);
    console.log(`   Current Stock: ${crateProduct.quantity}`);

    const currentStock = crateProduct.quantity;
    const previousStock = 104629.0;
    
    if (currentStock === 104639.0) {
      console.log(`\n🔧 Fixing stock from ${currentStock} to ${previousStock}...`);
      
      crateProduct.quantity = previousStock;
      await crateProduct.save();
      
      console.log(`✅ Crate stock corrected: ${currentStock} → ${previousStock}`);
    } else {
      console.log(`\n⚠️  Current stock (${currentStock}) doesn't match expected error value (104639.0)`);
      console.log(`   Manual verification needed. Expected previous value was: ${previousStock}`);
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\nDisconnected from MongoDB');
  }
}

fixCrateStock();
