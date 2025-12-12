import mongoose from 'mongoose';
import DriverLoad from './src/models/DriverLoad.js';
import Product from './src/models/Product.js';
import dotenv from 'dotenv';

dotenv.config();

const checkCounterSaleCodes = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find any load with counter sales
    const load = await DriverLoad.findOne({ 
      counterSales: { $exists: true, $ne: [] } 
    }).sort({ createdAt: -1 });
    
    if (!load) {
      console.log('❌ No loads with counter sales found');
      
      // Just check the counter sale codes from error message
      const errorCodes = ['FA300', 'LM300', 'SP600', 'CC1500'];
      console.log('\n🔍 Checking error codes:\n');
      
      for (const itemCode of errorCodes) {
        console.log(`Code: "${itemCode}"`);
        
        const product = await Product.findOne({
          $or: [
            { code: itemCode },
            { code: { $regex: itemCode, $options: 'i' } }
          ]
        });
        
        if (product) {
          console.log(`  ✅ Found: ${product.code} - Qty: ${product.quantity || 0}`);
        } else {
          console.log(`  ❌ Not found`);
          
          // Find similar codes
          const codeStart = itemCode.substring(0, 2);
          const similar = await Product.find({
            code: { $regex: codeStart, $options: 'i' }
          }).limit(5);
          
          if (similar.length > 0) {
            console.log(`  🔍 Similar (starting with ${codeStart}):`);
            similar.forEach(p => console.log(`     - ${p.code}`));
          }
        }
        console.log('');
      }
      
      // Show all product codes
      console.log('\n📦 All Product Codes:');
      const products = await Product.find({}).select('code').sort('code');
      products.forEach(p => {
        console.log(`  ${p.code}`);
      });
      
      process.exit(0);
    }

    console.log(`\n📋 Driver Load: ${load.loadNumber}`);
    console.log(`📦 Counter Sales: ${load.counterSales?.length || 0}`);
    
    if (load.counterSales && load.counterSales.length > 0) {
      console.log('\n🔍 Counter Sale Items:\n');
      
      const uniqueCodes = new Set();
      load.counterSales.forEach(sale => {
        sale.items.forEach(item => {
          uniqueCodes.add(item.itemCode);
        });
      });
      
      for (const itemCode of uniqueCodes) {
        console.log(`Code: "${itemCode}"`);
        
        // Check if product exists
        const product = await Product.findOne({
          $or: [
            { code: itemCode },
            { code: { $regex: `^${itemCode}/`, $options: 'i' } },
            { code: { $regex: `/${itemCode}$`, $options: 'i' } }
          ]
        });
        
        if (product) {
          console.log(`  ✅ Found: ${product.code} - Qty: ${product.quantity || 0}`);
        } else {
          console.log(`  ❌ Not found in Product database`);
          
          // Try to find similar
          const similar = await Product.find({
            code: { $regex: itemCode.substring(0, 3), $options: 'i' }
          }).limit(3);
          
          if (similar.length > 0) {
            console.log(`  🔍 Similar products:`);
            similar.forEach(p => console.log(`     - ${p.code} (${p.brandFullName})`));
          }
        }
        console.log('');
      }
    }

    // Show all product codes
    console.log('\n📦 All Product Codes:');
    const products = await Product.find({}).select('code brandFullName').sort('code');
    products.forEach(p => {
      console.log(`  ${p.code} - ${p.brandFullName}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

checkCounterSaleCodes();
