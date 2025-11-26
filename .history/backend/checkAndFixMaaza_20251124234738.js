import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function checkAndFixMaaza() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔍 Checking Maaza Product in Real-Time...\n');

    const Product = mongoose.model('Product', new mongoose.Schema({}, { strict: false }));

    // Find the exact product
    const product = await Product.findOne({ 
      brandFullName: '1.2L PET Maaza Mango RS. 70 (Pack of 12)' 
    });
    
    if (!product) {
      console.log('❌ Product not found');
      await mongoose.disconnect();
      return;
    }
    
    console.log('📦 Current Product State:');
    console.log(`   Name: ${product.brandFullName}`);
    console.log(`   ID: ${product._id}`);
    console.log(`   Current Quantity: ${product.quantity}`);
    console.log(`   Active: ${product.active}`);
    
    if (product.quantity !== 1000) {
      console.log(`\n🔧 Fixing quantity from ${product.quantity} to 1000...`);
      
      await Product.updateOne(
        { _id: product._id },
        { $set: { quantity: 1000, updatedAt: new Date() } }
      );
      
      // Verify the update
      const updated = await Product.findById(product._id);
      console.log(`✅ Updated! New quantity: ${updated.quantity}`);
    } else {
      console.log('\n✅ Quantity is already 1000');
    }
    
    // Also check for any negative or unusual quantities
    console.log('\n🔍 Checking for products with unusual quantities...');
    const unusual = await Product.find({
      $or: [
        { quantity: { $lt: 0 } },
        { quantity: { $gt: 0, $lt: 1000 } }
      ]
    });
    
    if (unusual.length > 0) {
      console.log(`⚠️ Found ${unusual.length} products with unusual quantities:`);
      unusual.forEach(p => {
        console.log(`   - ${p.brandFullName}: ${p.quantity}`);
      });
      
      console.log('\n🔧 Resetting all to 1000...');
      await Product.updateMany(
        { $or: [
          { quantity: { $lt: 0 } },
          { quantity: { $gt: 0, $lt: 1000 } }
        ]},
        { $set: { quantity: 1000, updatedAt: new Date() } }
      );
      console.log('✅ All products reset to 1000');
    } else {
      console.log('✅ All products have correct quantities');
    }

    await mongoose.disconnect();
    console.log('\n🎉 Done!');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkAndFixMaaza();
