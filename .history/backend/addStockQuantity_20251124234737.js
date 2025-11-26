import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

async function addStockQuantity() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const productsCollection = db.collection('products');

    console.log('\n📦 Fetching all products...');
    const products = await productsCollection.find({}).toArray();
    console.log(`Found ${products.length} products`);

    if (products.length === 0) {
      console.log('❌ No products found in database');
      await mongoose.disconnect();
      return;
    }

    console.log('\n🔄 Adding 1000 quantity to each product...');
    
    let updatedCount = 0;
    for (const product of products) {
      const currentQuantity = product.quantity || 0;
      const newQuantity = currentQuantity + 1000;

      await productsCollection.updateOne(
        { _id: product._id },
        { 
          $set: { 
            quantity: newQuantity,
            updatedAt: new Date()
          } 
        }
      );

      console.log(`✅ ${product.name}: ${currentQuantity} → ${newQuantity}`);
      updatedCount++;
    }

    console.log(`\n✅ Successfully updated ${updatedCount} products`);
    console.log('✅ Added 1000 quantity to each product');

    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

addStockQuantity();
