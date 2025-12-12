import mongoose from 'mongoose';
import Product from './src/models/Product.js';
import PickListExtracted from './src/models/PickListExtracted.js';
import dotenv from 'dotenv';

dotenv.config();

const debugStockCodes = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Get the picklist
    const picklistId = '69367238262fb38741230630';
    const picklist = await PickListExtracted.findById(picklistId);
    
    if (!picklist) {
      console.log('❌ Picklist not found');
      process.exit(1);
    }

    console.log(`\n📋 Picklist: ${picklist.pickListNumber}`);
    console.log(`📦 Total items: ${picklist.items.length}`);
    
    // Check first few item codes
    console.log('\n🔍 Checking item codes vs product codes:\n');
    
    for (let i = 0; i < Math.min(5, picklist.items.length); i++) {
      const item = picklist.items[i];
      const itemCode = item.itemName || item.itemCode.split('.').pop();
      
      console.log(`Item ${i + 1}: "${itemCode}" (sellQty: ${item.sellQty})`);
      
      // Try exact match
      let product = await Product.findOne({ code: itemCode });
      if (product) {
        console.log(`  ✅ Exact match: ${product.code} - Qty: ${product.quantity || 0}`);
      } else {
        console.log(`  ❌ No exact match for "${itemCode}"`);
        
        // Try regex match
        product = await Product.findOne({
          $or: [
            { code: { $regex: `^${itemCode}/`, $options: 'i' } },
            { code: { $regex: `/${itemCode}$`, $options: 'i' } }
          ]
        });
        
        if (product) {
          console.log(`  ✅ Regex match: ${product.code} - Qty: ${product.quantity || 0}`);
        } else {
          console.log(`  ❌ No regex match either`);
          
          // Show similar codes
          const similar = await Product.find({
            code: { $regex: itemCode, $options: 'i' }
          }).limit(3);
          
          if (similar.length > 0) {
            console.log(`  🔍 Similar codes found:`);
            similar.forEach(p => console.log(`     - ${p.code} (Qty: ${p.quantity || 0})`));
          }
        }
      }
      console.log('');
    }

    // Show all product codes
    console.log('\n📦 All Product Codes in Database:');
    const allProducts = await Product.find({}).select('code quantity').sort('code');
    allProducts.forEach(p => {
      console.log(`  ${p.code}: ${p.quantity || 0}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

debugStockCodes();
