import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

async function checkProductQuantities() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const productsCollection = db.collection('products');

    console.log('\n📦 Fetching all products...');
    const products = await productsCollection.find({}).toArray();
    console.log(`Found ${products.length} products\n`);

    if (products.length === 0) {
      console.log('❌ No products found in database');
      await mongoose.disconnect();
      return;
    }

    // Show first 10 products with details
    console.log('First 10 products with their quantities:');
    products.slice(0, 10).forEach((product, index) => {
      console.log(`${index + 1}. Name: ${product.name || 'N/A'}`);
      console.log(`   SKU: ${product.sku || 'N/A'}`);
      console.log(`   Quantity: ${product.quantity || 0}`);
      console.log(`   ID: ${product._id}`);
      console.log('');
    });

    // Count products with quantity 0
    const zeroQuantityCount = products.filter(p => !p.quantity || p.quantity === 0).length;
    const nonZeroQuantityCount = products.filter(p => p.quantity && p.quantity > 0).length;

    console.log('\n📊 Summary:');
    console.log(`Total Products: ${products.length}`);
    console.log(`Products with quantity 0: ${zeroQuantityCount}`);
    console.log(`Products with quantity > 0: ${nonZeroQuantityCount}`);

    if (nonZeroQuantityCount > 0) {
      console.log('\n✅ Products with stock:');
      products.filter(p => p.quantity && p.quantity > 0).slice(0, 5).forEach(p => {
        console.log(`  - ${p.name}: ${p.quantity}`);
      });
    }

    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

checkProductQuantities();
