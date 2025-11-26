import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function checkProductQuantities() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('📊 Checking Product Quantities...\n');

    const Product = mongoose.model('Product', new mongoose.Schema({}, { strict: false }));

    const allProducts = await Product.find({}).sort({ brandFullName: 1 });
    
    const withStock = allProducts.filter(p => (p.quantity || 0) > 0);
    const withoutStock = allProducts.filter(p => (p.quantity || 0) === 0);
    
    console.log(`Total Products: ${allProducts.length}`);
    console.log(`With Stock (qty > 0): ${withStock.length}`);
    console.log(`Without Stock (qty = 0): ${withoutStock.length}\n`);
    
    if (withoutStock.length > 0) {
      console.log('⚠️ Products with 0 quantity:');
      withoutStock.forEach((p, i) => {
        console.log(`  ${i + 1}. ${p.brandFullName || p.name} - Qty: ${p.quantity || 0}`);
      });
    }
    
    console.log('\n✅ Products with stock available:');
    withStock.slice(0, 10).forEach((p, i) => {
      console.log(`  ${i + 1}. ${p.brandFullName || p.name} - Qty: ${p.quantity || 0}`);
    });
    
    if (withStock.length > 10) {
      console.log(`  ... and ${withStock.length - 10} more`);
    }

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkProductQuantities();
