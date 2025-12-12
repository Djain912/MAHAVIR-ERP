import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const updateAllStocks = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const result = await Product.updateMany(
      {},
      { $set: { quantity: 50000 } }
    );

    console.log(`✅ Updated ${result.modifiedCount} products to quantity: 50000`);
    
    const products = await Product.find({}).limit(10);
    console.log('\n📦 Sample products:');
    products.forEach(p => {
      console.log(`  ${p.code} - ${p.brandFullName}: Qty = ${p.quantity || 'N/A'}`);
    });
    
    const totalProducts = await Product.countDocuments({});
    const with50k = await Product.countDocuments({ quantity: 50000 });
    console.log(`\n📊 Total products: ${totalProducts}`);
    console.log(`📊 Products with 50,000 quantity: ${with50k}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

updateAllStocks();
