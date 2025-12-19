/**
 * Set all product quantities to 100000
 * Run with: node set-all-products-quantity.js
 */

import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://mahavirepl:mahavirepl@cluster0.xpsbk.mongodb.net/cocacola_erp?retryWrites=true&w=majority';

async function setAllProductsQuantity() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get current product count
    const totalProducts = await Product.countDocuments();
    console.log(`📦 Found ${totalProducts} products\n`);

    // Update all products to have quantity = 100000
    console.log('🔄 Setting all product quantities to 100000...');
    const result = await Product.updateMany(
      {}, // Update all products
      { $set: { quantity: 100000 } }
    );

    console.log(`✅ Updated ${result.modifiedCount} products`);
    console.log(`   Matched: ${result.matchedCount}`);
    console.log(`   Modified: ${result.modifiedCount}\n`);

    // Verify the update
    const sampleProducts = await Product.find()
      .select('code name quantity')
      .limit(5)
      .lean();

    console.log('📋 Sample products after update:');
    sampleProducts.forEach(p => {
      console.log(`   ${p.code} - ${p.name}: ${p.quantity}`);
    });

    console.log('\n✅ All products now have quantity = 100000');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

setAllProductsQuantity();
