import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const addMissingProducts = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const missingProducts = [
      {
        code: 'FA300',
        brandFullName: '300ML RGB Fanta Orange',
        name: 'Fanta',
        size: '300ml',
        headBrand: 'Fanta',
        brandName: 'Fanta',
        ml: '300',
        type: 'RGB',
        brand: 'Fanta',
        mrp: '20',
        packSize: '24',
        purchaseRate: 15,
        quantity: 50000,
        active: true,
        category: 'Beverage'
      },
      {
        code: 'LM300',
        brandFullName: '300ML RGB Limca',
        name: 'Limca',
        size: '300ml',
        headBrand: 'Limca',
        brandName: 'Limca',
        ml: '300',
        type: 'RGB',
        brand: 'Limca',
        mrp: '20',
        packSize: '24',
        purchaseRate: 15,
        quantity: 50000,
        active: true,
        category: 'Beverage'
      },
      {
        code: 'SP600',
        brandFullName: '600ML PET Sprite',
        name: 'Sprite',
        size: '600ml',
        headBrand: 'Sprite',
        brandName: 'Sprite',
        ml: '600',
        type: 'PET',
        brand: 'Sprite',
        mrp: '40',
        packSize: '24',
        purchaseRate: 30,
        quantity: 50000,
        active: true,
        category: 'Beverage'
      },
      {
        code: 'CC1500',
        brandFullName: '1.5L PET Coca Cola',
        name: 'Coca Cola',
        size: '1.5L',
        headBrand: 'Coca Cola',
        brandName: 'Coca Cola',
        ml: '1500',
        type: 'PET',
        brand: 'Coca Cola',
        mrp: '75',
        packSize: '12',
        purchaseRate: 60,
        quantity: 50000,
        active: true,
        category: 'Beverage'
      }
    ];

    console.log('\n📦 Adding missing products:\n');

    for (const productData of missingProducts) {
      const existing = await Product.findOne({ code: productData.code });
      
      if (existing) {
        console.log(`⚠️  ${productData.code} already exists, updating quantity...`);
        existing.quantity = 50000;
        await existing.save();
        console.log(`✅ Updated ${productData.code} - Qty: ${existing.quantity}`);
      } else {
        const product = new Product(productData);
        await product.save();
        console.log(`✅ Added ${product.code} - ${product.brandFullName} - Qty: ${product.quantity}`);
      }
    }

    console.log('\n✅ All missing products added/updated!');

    // Verify
    const total = await Product.countDocuments({});
    console.log(`📊 Total products in database: ${total}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

addMissingProducts();
