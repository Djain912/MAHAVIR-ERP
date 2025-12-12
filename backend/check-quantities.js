import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const checkProductQuantities = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Direct query without schema validation
    const db = mongoose.connection.db;
    const productsCollection = db.collection('products');
    
    // Get a sample product
    const sampleProducts = await productsCollection.find({}).limit(5).toArray();
    
    console.log('\n📦 Sample products from database (raw):');
    sampleProducts.forEach(p => {
      console.log(`\nCode: ${p.code}`);
      console.log(`Has quantity field: ${p.hasOwnProperty('quantity')}`);
      console.log(`Quantity value: ${p.quantity}`);
      console.log(`All fields:`, Object.keys(p));
    });

    // Count products with quantity field
    const withQty = await productsCollection.countDocuments({ quantity: { $exists: true } });
    const total = await productsCollection.countDocuments({});
    
    console.log(`\n📊 Stats:`);
    console.log(`Total products: ${total}`);
    console.log(`Products with quantity field: ${withQty}`);
    console.log(`Products without quantity field: ${total - withQty}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

checkProductQuantities();
