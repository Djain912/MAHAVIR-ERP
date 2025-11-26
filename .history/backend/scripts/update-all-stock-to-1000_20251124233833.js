/**
 * Update All Product Stock to 1000 Units
 * This script updates remainingQuantity of all stock batches to 1000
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

async function updateAllStockTo1000() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('📊 Fetching all stock records...\n');
    
    // Get all stock records
    const stockRecords = await StockIn.find({}).populate('productId');
    
    console.log(`Found ${stockRecords.length} stock records\n`);
    console.log('='.repeat(60));
    console.log('Updating stock quantities to 1000 units...\n');

    let updated = 0;
    let errors = 0;

    for (const stock of stockRecords) {
      try {
        const oldQuantity = stock.remainingQuantity;
        const oldTotal = stock.quantity;
        
        // Update both quantity and remainingQuantity to 1000
        stock.quantity = 1000;
        stock.remainingQuantity = 1000;
        await stock.save();

        updated++;

        const productName = stock.productId?.brandFullName || 'Unknown Product';
        console.log(`✅ Updated: ${productName}`);
        console.log(`   Batch: ${stock.batchNo}`);
        console.log(`   Old Qty: ${oldTotal} → New Qty: 1000`);
        console.log(`   Old Remaining: ${oldQuantity} → New Remaining: 1000\n`);

      } catch (error) {
        errors++;
        console.error(`❌ Error updating stock ${stock._id}:`, error.message);
      }
    }

    console.log('='.repeat(60));
    console.log('\n📊 SUMMARY\n');
    console.log(`✅ Successfully updated: ${updated} stock records`);
    console.log(`❌ Errors: ${errors}`);
    console.log(`📦 All products now have 1000 units in each batch\n`);

    // Show total stock per product
    console.log('='.repeat(60));
    console.log('\n📋 STOCK SUMMARY BY PRODUCT\n');

    const products = await Product.find({});
    
    for (const product of products) {
      const stocks = await StockIn.find({ productId: product._id });
      const totalStock = stocks.reduce((sum, s) => sum + s.remainingQuantity, 0);
      const batchCount = stocks.length;

      if (batchCount > 0) {
        console.log(`${product.brandFullName}`);
        console.log(`  Code: ${product.code}`);
        console.log(`  Batches: ${batchCount}`);
        console.log(`  Total Stock: ${totalStock} units (${batchCount} × 1000)`);
        console.log('');
      }
    }

    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB\n');
    console.log('🎉 All stock quantities updated to 1000 units!\n');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the script
updateAllStockTo1000();
