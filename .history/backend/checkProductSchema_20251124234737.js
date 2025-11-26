import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/mahavir-erp';

async function checkProductSchema() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const db = mongoose.connection.db;
    const productsCollection = db.collection('products');

    console.log('\n📦 Fetching sample product...');
    const sampleProduct = await productsCollection.findOne({});
    
    if (!sampleProduct) {
      console.log('❌ No products found');
      await mongoose.disconnect();
      return;
    }

    console.log('\n🔍 Sample Product Structure:');
    console.log(JSON.stringify(sampleProduct, null, 2));

    console.log('\n📋 Available Fields:');
    console.log(Object.keys(sampleProduct).join(', '));

    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  } catch (error) {
    console.error('❌ Error:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

checkProductSchema();
