/**
 * Script to update stock quantities to 100,000 for CRT, EPC, and RGB Bottels
 * Usage: node update-stock-to-100k.mjs
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

// Product Schema (minimal for update)
const productSchema = new mongoose.Schema({
  name: String,
  brandFullName: String,
  quantity: Number,
}, { collection: 'products' });

const Product = mongoose.model('Product', productSchema);

const TARGET_QUANTITY = 100000;
const PRODUCTS_TO_UPDATE = ['Crate', 'EPC', 'RGB Bottels'];

async function updateStock() {
  try {
    console.log('🔗 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    for (const productName of PRODUCTS_TO_UPDATE) {
      console.log(`📦 Updating: ${productName}`);
      
      const result = await Product.updateMany(
        {
          $or: [
            { name: { $regex: productName, $options: 'i' } },
            { brandFullName: { $regex: productName, $options: 'i' } }
          ]
        },
        { $set: { quantity: TARGET_QUANTITY } }
      );

      if (result.matchedCount > 0) {
        console.log(`   ✓ Updated ${result.modifiedCount} document(s)`);
        console.log(`   └─ Quantity set to: ${TARGET_QUANTITY.toLocaleString()}`);
      } else {
        console.log(`   ⚠ No products found matching "${productName}"`);
      }
      console.log();
    }

    // Verify the updates
    console.log('📋 Verification:');
    for (const productName of PRODUCTS_TO_UPDATE) {
      const product = await Product.findOne({
        $or: [
          { name: { $regex: productName, $options: 'i' } },
          { brandFullName: { $regex: productName, $options: 'i' } }
        ]
      });

      if (product) {
        console.log(`   ${product.name || product.brandFullName}: ${product.quantity.toLocaleString('en-IN')} (boxes.pcs)`);
      }
    }

    console.log('\n✅ Stock update completed successfully!');
    await mongoose.connection.close();
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    if (mongoose.connection.readyState > 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
}

updateStock();
