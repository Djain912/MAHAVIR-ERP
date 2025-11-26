/**
 * Create Stock Records with 1000 Units for All Products
 * This script creates new stock batches for all products with 1000 units each
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });

// Import models
import StockIn from '../src/models/StockIn.js';
import Product from '../src/models/Product.js';

async function createStockForAllProducts() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('📊 Fetching all products...\n');
    
    // Get all products
    const products = await Product.find({});
    
    if (products.length === 0) {
      console.log('⚠️ No products found in database!');
      console.log('Please add products first before running this script.\n');
      await mongoose.disconnect();
      return;
    }

    console.log(`Found ${products.length} products\n`);
    console.log('='.repeat(60));
    console.log('Creating stock records with 1000 units each...\n');

    let created = 0;
    let errors = 0;

    for (const product of products) {
      try {
        // Check if stock already exists for this product
        const existingStock = await StockIn.findOne({ productId: product._id });

        if (existingStock) {
          // Update existing stock
          existingStock.quantity = 1000;
          existingStock.remainingQuantity = 1000;
          await existingStock.save();
          console.log(`✅ Updated: ${product.brandFullName}`);
        } else {
          // Create new stock
          const expiryDate = new Date();
          expiryDate.setFullYear(expiryDate.getFullYear() + 1); // 1 year expiry

          const newStock = new StockIn({
            productId: product._id,
            quantity: 1000,
            remainingQuantity: 1000,
            batchNo: `BATCH-${product.code}-${Date.now()}`,
            purchaseRate: product.purchasePrice || 50,
            dateReceived: new Date(),
            expiryDate: expiryDate,
            supplier: 'Initial Stock'
          });

          await newStock.save();
          console.log(`✅ Created: ${product.brandFullName}`);
        }

        console.log(`   Code: ${product.code}`);
        console.log(`   Quantity: 1000 units`);
        console.log(`   Purchase Rate: ₹${product.purchasePrice || 50}`);
        console.log('');

        created++;

      } catch (error) {
        errors++;
        console.error(`❌ Error for ${product.brandFullName}:`, error.message);
      }
    }

    console.log('='.repeat(60));
    console.log('\n📊 SUMMARY\n');
    console.log(`✅ Successfully processed: ${created} products`);
    console.log(`❌ Errors: ${errors}`);
    console.log(`📦 All products now have 1000 units in stock\n`);

    // Show final stock summary
    console.log('='.repeat(60));
    console.log('\n📋 FINAL STOCK SUMMARY\n');

    const totalStockRecords = await StockIn.countDocuments();
    const totalQuantity = await StockIn.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: '$remainingQuantity' }
        }
      }
    ]);

    console.log(`Total Stock Records: ${totalStockRecords}`);
    console.log(`Total Units Available: ${totalQuantity[0]?.total || 0}\n`);

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB\n');
    console.log('🎉 Stock creation/update complete!\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the script
createStockForAllProducts();
