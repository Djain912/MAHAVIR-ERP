import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

import Product from '../src/models/Product.js';
import StockIn from '../src/models/StockIn.js';

async function deleteTodaysProducts() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find products created today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayProducts = await Product.find({
      createdAt: { $gte: today }
    });

    if (todayProducts.length === 0) {
      console.log('✅ No products created today to delete');
      process.exit(0);
    }

    console.log(`\n🔍 Found ${todayProducts.length} products created today`);
    console.log('\n📋 Products to be deleted:');
    
    const productIds = [];
    for (const product of todayProducts) {
      console.log(`   - ${product.code} (${product.name})`);
      productIds.push(product._id);
    }

    // Delete associated stock entries
    const stockDeleteResult = await StockIn.deleteMany({
      productId: { $in: productIds }
    });

    console.log(`\n🗑️  Deleted ${stockDeleteResult.deletedCount} stock entries`);

    // Delete the products
    const productDeleteResult = await Product.deleteMany({
      _id: { $in: productIds }
    });

    console.log(`🗑️  Deleted ${productDeleteResult.deletedCount} products`);

    console.log('\n✅ Cleanup complete!');
    console.log('📋 Only your original products remain in the database.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

deleteTodaysProducts();
