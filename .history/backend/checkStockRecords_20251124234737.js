import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function checkStockRecords() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('📊 Checking Stock Records vs Products...\n');

    const Product = mongoose.model('Product', new mongoose.Schema({}, { strict: false }));
    const StockIn = mongoose.model('StockIn', new mongoose.Schema({}, { strict: false }));

    // Get all products
    const products = await Product.find({}).limit(10);
    console.log(`Found ${products.length} products (showing first 10)\n`);

    // Get all stock records
    const allStocks = await StockIn.find({});
    console.log(`Found ${allStocks.length} StockIn records\n`);

    console.log('Sample Products:');
    for (const product of products) {
      const stocks = await StockIn.find({ productId: product._id });
      const totalRemaining = stocks.reduce((sum, s) => sum + (s.remainingQuantity || 0), 0);
      
      console.log(`  Product: ${product.brandFullName || product.name}`);
      console.log(`    ID: ${product._id}`);
      console.log(`    Product.quantity: ${product.quantity || 0}`);
      console.log(`    StockIn records: ${stocks.length}`);
      console.log(`    Total remaining in StockIn: ${totalRemaining}`);
      console.log('');
    }

    console.log('\n🔍 KEY FINDING:');
    if (allStocks.length === 0) {
      console.log('❌ NO STOCKIN RECORDS EXIST!');
      console.log('   The dispatch API checks StockIn.remainingQuantity');
      console.log('   But there are no StockIn records in the database');
      console.log('   This is why dispatch always shows "insufficient stock"');
    } else {
      console.log('✅ StockIn records exist');
    }

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkStockRecords();
