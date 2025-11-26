import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

import Product from '../src/models/Product.js';
import StockIn from '../src/models/StockIn.js';

async function deleteAutoCreatedProducts() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find all auto-created products
    const autoCreatedProducts = await Product.find({
      description: { $regex: 'Auto-created from PickList', $options: 'i' }
    });

    console.log(`\n🔍 Found ${autoCreatedProducts.length} auto-created products`);

    if (autoCreatedProducts.length === 0) {
      console.log('✅ No auto-created products to delete');
      process.exit(0);
    }

    // Get their IDs
    const productIds = autoCreatedProducts.map(p => p._id);

    // Delete associated stock entries
    const stockDeleteResult = await StockIn.deleteMany({
      productId: { $in: productIds }
    });

    console.log(`🗑️  Deleted ${stockDeleteResult.deletedCount} stock entries`);

    // Delete the products
    const productDeleteResult = await Product.deleteMany({
      _id: { $in: productIds }
    });

    console.log(`🗑️  Deleted ${productDeleteResult.deletedCount} auto-created products`);

    console.log('\n✅ Cleanup complete!');
    console.log('📋 Your original products are preserved.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

deleteAutoCreatedProducts();
