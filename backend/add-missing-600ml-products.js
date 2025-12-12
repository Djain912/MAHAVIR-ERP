import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const addMissing600mlProducts = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Define missing 600ml products based on brand patterns
    const productsToAdd = [
      {
        code: 'TU600',
        brandFullName: '600ML PET Thumps Up',
        name: 'Thumps Up 600ml',
        mrp: '40',
        ml: '600',
        type: 'PET',
        brand: 'Thumps Up',
        packSize: 'Pack of 24',
        pricePerUnit: 40,
        purchaseRate: 25,
        quantity: 100000,
        gstRate: 28,
        hsnCode: '2202',
        active: true
      },
      {
        code: 'CC600',
        brandFullName: '600ML PET Coca Cola',
        name: 'Coca Cola 600ml',
        mrp: '40',
        ml: '600',
        type: 'PET',
        brand: 'Coca Cola',
        packSize: 'Pack of 24',
        pricePerUnit: 40,
        purchaseRate: 25,
        quantity: 100000,
        gstRate: 28,
        hsnCode: '2202',
        active: true
      },
      {
        code: 'MZ600',
        brandFullName: '600ML PET Maaza Mango',
        name: 'Maaza 600ml',
        mrp: '35',
        ml: '600',
        type: 'PET',
        brand: 'Maaza',
        packSize: 'Pack of 24',
        pricePerUnit: 35,
        purchaseRate: 20,
        quantity: 100000,
        gstRate: 28,
        hsnCode: '2202',
        active: true
      }
    ];

    // Insert new products
    console.log('📥 Adding missing 600ml products...');
    const result = await Product.insertMany(productsToAdd, { ordered: false });
    console.log(`✅ Added ${result.length} new products\n`);

    // Verify all now exist
    console.log('🔍 Verifying:');
    const codes = ['TU600', 'CC600', 'MZ600'];
    for (const code of codes) {
      const product = await Product.findOne({ code });
      console.log(`  ${code}: ${product ? `✅ Exists (Qty: ${product.quantity})` : '❌ NOT FOUND'}`);
    }

    const totalProducts = await Product.countDocuments({});
    console.log(`\n📊 Total products now: ${totalProducts}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

addMissing600mlProducts();
