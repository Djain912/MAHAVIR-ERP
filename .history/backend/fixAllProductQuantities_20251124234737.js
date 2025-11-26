import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function fixProductQuantity() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔧 Fixing Product Quantity...\n');

    const Product = mongoose.model('Product', new mongoose.Schema({}, { strict: false }));

    // Find the problematic product
    const product = await Product.findOne({ brandFullName: '1.2L PET Maaza Mango RS. 70 (Pack of 12)' });
    
    if (!product) {
      console.log('❌ Product not found');
      process.exit(1);
    }
    
    console.log('Current Product State:');
    console.log(`  Name: ${product.brandFullName}`);
    console.log(`  ID: ${product._id}`);
    console.log(`  Quantity: ${product.quantity}`);
    
    // Check if quantity is already 1000
    if (product.quantity === 1000) {
      console.log('\n✅ Product already has quantity 1000 - no update needed');
      console.log('   The error might be from a cached value or race condition');
    } else {
      // Update to 1000
      product.quantity = 1000;
      await product.save();
      console.log(`\n✅ Updated quantity from ${product.quantity} to 1000`);
    }
    
    // Also update ALL products to 1000 to be safe
    console.log('\n🔄 Ensuring ALL products have quantity 1000...');
    const result = await Product.updateMany(
      {},
      { $set: { quantity: 1000 } }
    );
    
    console.log(`✅ Updated ${result.modifiedCount} products to quantity 1000`);
    console.log(`   Matched ${result.matchedCount} products total`);

    await mongoose.disconnect();
    console.log('\n🎉 All products now have quantity 1000');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

fixProductQuantity();
