/**
 * Add 1000 Stock Units for All Products
 * Creates new stock batch for each product
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import Product from '../src/models/Product.js';
import StockIn from '../src/models/StockIn.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/cocacola_erp';

async function addStock() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('\n✅ Connected to MongoDB\n');
    console.log('📦 Adding 1000 units of stock for all products...\n');
    console.log('=' .repeat(60));

    // Get all active products
    const products = await Product.find({ active: true });
    console.log(`\n📊 Found ${products.length} active products\n`);

    const batchDate = new Date();
    const batchPrefix = `BATCH-${batchDate.getFullYear()}${(batchDate.getMonth() + 1).toString().padStart(2, '0')}${batchDate.getDate().toString().padStart(2, '0')}`;

    let successCount = 0;
    let errorCount = 0;

    for (const product of products) {
      try {
        // Create stock batch
        const stockBatch = new StockIn({
          productId: product._id,
          quantity: 1000.0,
          remainingQuantity: 1000.0,
          batchNo: `${batchPrefix}-${product.code || product._id.toString().slice(-6)}`,
          purchaseRate: product.purchasePrice || 0,
          dateReceived: batchDate,
          expiryDate: new Date(batchDate.getFullYear() + 2, batchDate.getMonth(), batchDate.getDate()), // 2 years expiry
          supplier: 'Initial Stock'
        });

        await stockBatch.save();
        successCount++;

        console.log(`✅ ${successCount}. ${product.brandFullName || product.name}`);
        console.log(`   Code: ${product.code || 'N/A'}`);
        console.log(`   Batch: ${stockBatch.batchNo}`);
        console.log(`   Quantity: 1000.0 units`);
        console.log('');

      } catch (error) {
        errorCount++;
        console.error(`❌ Failed for ${product.brandFullName || product.name}: ${error.message}`);
      }
    }

    console.log('=' .repeat(60));
    console.log('\n📊 Summary:');
    console.log(`   Total Products: ${products.length}`);
    console.log(`   Success: ${successCount}`);
    console.log(`   Errors: ${errorCount}`);
    console.log(`   Total Stock Added: ${successCount * 1000} units`);

    // Verify total stock
    const totalStockRecords = await StockIn.countDocuments();
    const totalQuantity = await StockIn.aggregate([
      {
        $group: {
          _id: null,
          totalQty: { $sum: '$quantity' },
          totalRemaining: { $sum: '$remainingQuantity' }
        }
      }
    ]);

    console.log('\n✅ Database Status:');
    console.log(`   Total Stock Records: ${totalStockRecords}`);
    console.log(`   Total Quantity: ${totalQuantity[0]?.totalQty || 0} units`);
    console.log(`   Remaining Quantity: ${totalQuantity[0]?.totalRemaining || 0} units`);

    console.log('\n🎉 Stock addition complete!\n');

    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB\n');

  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

addStock();
