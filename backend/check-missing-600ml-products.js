import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const findMissingProducts = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Search for 600ml products
    const search600 = await Product.find({
      $or: [
        { code: { $regex: '600', $options: 'i' } },
        { brandFullName: { $regex: '600', $options: 'i' } },
        { name: { $regex: '600', $options: 'i' } }
      ]
    });

    console.log('📦 Products with "600" in code/name/brand:');
    if (search600.length === 0) {
      console.log('   ❌ None found\n');
    } else {
      search600.forEach(p => {
        console.log(`  ${p.code} - ${p.brandFullName} (Qty: ${p.quantity})`);
      });
      console.log();
    }

    // Search for specific missing codes
    const missingCodes = ['TU600', 'CC600', 'MZ600', 'TUP600', 'CCP600', 'MZP600'];
    console.log('🔍 Checking specific product codes:');
    for (const code of missingCodes) {
      const product = await Product.findOne({ code });
      console.log(`  ${code}: ${product ? `✅ Found (Qty: ${product.quantity})` : '❌ NOT FOUND'}`);
    }

    console.log('\n📋 All products in database:');
    const allProducts = await Product.find({}).select('code brandFullName quantity').sort({ code: 1 });
    console.log(`Total: ${allProducts.length} products\n`);
    allProducts.forEach(p => {
      console.log(`  ${p.code || 'NO_CODE'} - ${p.brandFullName} (Qty: ${p.quantity})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

findMissingProducts();
