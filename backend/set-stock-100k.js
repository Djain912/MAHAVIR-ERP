import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const TARGET = 100000;

const updateAllStocks = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const result = await Product.updateMany(
      {},
      { $set: { quantity: TARGET } }
    );

    console.log(`✅ Updated ${result.modifiedCount} products to quantity: ${TARGET}`);
    
    const sample = await Product.find({}).limit(10);
    console.log('\n📦 Sample products:');
    sample.forEach(p => {
      console.log(`  ${p.code || p.brandFullName || p._id} - Qty = ${p.quantity}`);
    });

    const totalProducts = await Product.countDocuments({});
    const withTarget = await Product.countDocuments({ quantity: TARGET });
    console.log(`\n📊 Total products: ${totalProducts}`);
    console.log(`📊 Products with ${TARGET} quantity: ${withTarget}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

updateAllStocks();
