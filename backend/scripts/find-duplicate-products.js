import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

import Product from '../src/models/Product.js';
import StockIn from '../src/models/StockIn.js';

async function findDuplicates() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get all products
    const allProducts = await Product.find({}).sort({ createdAt: -1 });
    
    console.log(`\n📊 Total products: ${allProducts.length}`);

    // Find products created today (likely auto-created)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayProducts = await Product.find({
      createdAt: { $gte: today }
    });

    console.log(`\n🆕 Products created today: ${todayProducts.length}`);

    if (todayProducts.length > 0) {
      console.log('\n📋 Today\'s Products:');
      for (const product of todayProducts) {
        const stockCount = await StockIn.countDocuments({ productId: product._id });
        console.log(`   ${product.code} - ${product.name}`);
        console.log(`      ID: ${product._id}`);
        console.log(`      Brand: ${product.brandFullName || 'N/A'}`);
        console.log(`      Stock Entries: ${stockCount}`);
        console.log(`      Created: ${product.createdAt}`);
      }

      console.log('\n❓ Do you want to delete these products? (They look like auto-created ones)');
      console.log('   Run: node scripts/delete-todays-products.js');
    }

    // Check for products with codes like "1.00.XXX", "2.00.XXX" (picklist format)
    const picklistStyleProducts = await Product.find({
      code: { $regex: /^\d+\.\d+\./ }
    });

    console.log(`\n🎯 Products with picklist-style codes (X.XX.XXX): ${picklistStyleProducts.length}`);
    
    if (picklistStyleProducts.length > 0) {
      console.log('\n📋 Picklist-style Products:');
      for (const product of picklistStyleProducts.slice(0, 10)) {
        console.log(`   ${product.code} - ${product.name} (Created: ${product.createdAt.toISOString().split('T')[0]})`);
      }
      if (picklistStyleProducts.length > 10) {
        console.log(`   ... and ${picklistStyleProducts.length - 10} more`);
      }
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

findDuplicates();
